; MoveBit Windows NSIS smooth in-place upgrade helper
; Silently stops any background tray instance owned by the current user
; so upgrading over an existing installation never stalls on locked files.
!macro customCheckAppRunning
  DetailPrint "Checking for running MoveBit instance..."
  nsExec::ExecToLog `"$CmdPath" /C taskkill /F /T /IM "${APP_EXECUTABLE_FILENAME}" /FI "USERNAME eq %USERNAME%"`
  Pop $0
  ${If} $0 == 0
    DetailPrint "Closed running MoveBit instance, waiting for file handles to release..."
    Sleep 600
  ${EndIf}
!macroend
