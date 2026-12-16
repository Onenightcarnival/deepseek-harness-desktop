!macro NSIS_HOOK_PREUNINSTALL
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "DSH Launcher"
  ${If} $0 == '$\"$INSTDIR\dsh-launcher.exe$\"'
  ${AndIf} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "DSH Launcher"
  ${EndIf}
!macroend
