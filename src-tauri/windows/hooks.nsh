!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Classes\MusicDeck Playlist\DefaultIcon" "" "$INSTDIR\mdeck.ico,0"
  !insertmacro UPDATEFILEASSOC
!macroend
