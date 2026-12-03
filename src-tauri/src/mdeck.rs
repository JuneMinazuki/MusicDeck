use flate2::read::ZlibDecoder;
use flate2::write::ZlibEncoder;
use flate2::Compression;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

const MAGIC: &[u8; 4] = b"MDEC";
const FORMAT_VERSION: u8 = 1;
const FLAG_COMPRESSED: u8 = 1 << 0;
const FLAG_EMBEDDED: u8 = 1 << 1;

pub struct PendingMdeckState(pub Mutex<Option<String>>);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MdeckDirectory {
    pub id: String,
    pub name: String,
    pub path: String,
    pub order: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportTrackInput {
    pub id: String,
    pub name: String,
    pub file_path: String,
    pub duration: f64,
    pub dir_path: Option<String>,
    pub dir_name: Option<String>,
    pub order: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MdeckTrack {
    pub id: String,
    pub name: String,
    pub file_path: String,
    pub duration: f64,
    pub dir_path: Option<String>,
    pub dir_name: Option<String>,
    pub order: Option<i64>,
    pub embedded_audio: Option<Vec<u8>>,
    pub embedded_ext: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MdeckPayload {
    pub directories: Vec<MdeckDirectory>,
    pub tracks: Vec<MdeckTrack>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedTrack {
    pub id: String,
    pub name: String,
    pub file_path: String,
    pub duration: f64,
    pub dir_path: Option<String>,
    pub dir_name: Option<String>,
    pub order: Option<i64>,
    pub missing: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportMdeckResult {
    pub directories: Vec<MdeckDirectory>,
    pub tracks: Vec<ImportedTrack>,
}

#[tauri::command]
pub fn take_pending_mdeck(state: State<'_, PendingMdeckState>) -> Option<String> {
    state.0.lock().ok().and_then(|mut guard| guard.take())
}

#[tauri::command]
pub fn export_mdeck(
    file_path: String,
    tracks: Vec<ExportTrackInput>,
    directories: Vec<MdeckDirectory>,
    embed_audio: bool,
    compress: bool,
) -> Result<(), String> {
    let mut mdeck_tracks = Vec::with_capacity(tracks.len());

    for t in tracks {
        let (embedded_audio, embedded_ext) = if embed_audio {
            let p = Path::new(&t.file_path);
            let bytes = fs::read(p)
                .map_err(|e| format!("Failed to read audio file '{}': {}", t.file_path, e))?;
            let ext = p
                .extension()
                .and_then(|s| s.to_str())
                .map(|s| s.to_string());
            (Some(bytes), ext)
        } else {
            (None, None)
        };

        mdeck_tracks.push(MdeckTrack {
            id: t.id,
            name: t.name,
            file_path: t.file_path,
            duration: t.duration,
            dir_path: t.dir_path,
            dir_name: t.dir_name,
            order: t.order,
            embedded_audio,
            embedded_ext,
        });
    }

    let payload = MdeckPayload {
        directories,
        tracks: mdeck_tracks,
    };

    let encoded = bincode::serialize(&payload)
        .map_err(|e| format!("Failed to serialize .mdeck payload: {}", e))?;

    let final_payload = if compress {
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
        encoder
            .write_all(&encoded)
            .map_err(|e| format!("Failed to compress .mdeck payload: {}", e))?;
        encoder
            .finish()
            .map_err(|e| format!("Failed to finish compression: {}", e))?
    } else {
        encoded
    };

    let mut flags: u8 = 0;
    if compress {
        flags |= FLAG_COMPRESSED;
    }
    if embed_audio {
        flags |= FLAG_EMBEDDED;
    }

    let mut out = Vec::with_capacity(6 + final_payload.len());
    out.extend_from_slice(MAGIC);
    out.push(FORMAT_VERSION);
    out.push(flags);
    out.extend_from_slice(&final_payload);

    fs::write(&file_path, out).map_err(|e| format!("Failed to write '{}': {}", file_path, e))?;
    Ok(())
}

#[tauri::command]
pub fn import_mdeck(app: AppHandle, file_path: String) -> Result<ImportMdeckResult, String> {
    let raw = fs::read(&file_path)
        .map_err(|e| format!("Failed to read '{}': {}", file_path, e))?;

    if raw.len() < 6 || &raw[0..4] != MAGIC {
        return Err("Invalid .mdeck file: unrecognized header.".to_string());
    }

    let version = raw[4];
    if version != FORMAT_VERSION {
        return Err(format!("Unsupported .mdeck version: {}", version));
    }

    let flags = raw[5];
    let is_compressed = (flags & FLAG_COMPRESSED) != 0;
    let payload_bytes = &raw[6..];

    let decoded_bytes = if is_compressed {
        let mut decoder = ZlibDecoder::new(payload_bytes);
        let mut buf = Vec::new();
        decoder
            .read_to_end(&mut buf)
            .map_err(|e| format!("Failed to decompress .mdeck file: {}", e))?;
        buf
    } else {
        payload_bytes.to_vec()
    };

    let payload: MdeckPayload = bincode::deserialize(&decoded_bytes)
        .map_err(|e| format!("Failed to parse .mdeck data: {}", e))?;

    let mut cache_dir: Option<PathBuf> = None;
    let mut imported_tracks = Vec::with_capacity(payload.tracks.len());

    for t in payload.tracks {
        let (resolved_path, missing) = if let Some(audio_bytes) = t.embedded_audio {
            let dir = match &cache_dir {
                Some(d) => d.clone(),
                None => {
                    let app_data = app
                        .path()
                        .app_data_dir()
                        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
                    let target = app_data.join("mdeck_cache").join(Uuid::new_v4().to_string());
                    fs::create_dir_all(&target)
                        .map_err(|e| format!("Failed to create cache dir: {}", e))?;
                    cache_dir = Some(target.clone());
                    target
                }
            };

            let ext = t.embedded_ext.as_deref().unwrap_or("bin");
            let safe_id: String = t
                .id
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
                .collect();
            let file_name = if safe_id.is_empty() {
                format!("{}.{}", Uuid::new_v4(), ext)
            } else {
                format!("{}.{}", safe_id, ext)
            };
            let out_path = dir.join(file_name);
            fs::write(&out_path, audio_bytes)
                .map_err(|e| format!("Failed to extract embedded audio: {}", e))?;

            (out_path.to_string_lossy().to_string(), false)
        } else {
            let exists = Path::new(&t.file_path).exists();
            (t.file_path, !exists)
        };

        imported_tracks.push(ImportedTrack {
            id: t.id,
            name: t.name,
            file_path: resolved_path,
            duration: t.duration,
            dir_path: t.dir_path,
            dir_name: t.dir_name,
            order: t.order,
            missing,
        });
    }

    Ok(ImportMdeckResult {
        directories: payload.directories,
        tracks: imported_tracks,
    })
}
