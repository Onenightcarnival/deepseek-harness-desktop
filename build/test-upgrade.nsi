Unicode true
RequestExecutionLevel user
SilentInstall silent
Name "DSH Launcher upgrade checks"
OutFile "..\staging\test-upgrade.exe"
!include LogicLib.nsh
!include "..\src-tauri\hooks.nsh"

; 仅运行纯判断宏。测试不访问注册表、快捷方式或卸载器。
!macro ExpectInstall result code
  !insertmacro DshClassify
  ${If} $DshLegacy != "${result}"
    SetErrorLevel ${code}
    Quit
  ${EndIf}
!macroend

!macro ExpectStartup expected code
  !insertmacro DshMatchStartup $0 "${DSH_OLD_EXE}" $1
  ${If} $1 != ${expected}
    SetErrorLevel ${code}
    Quit
  ${EndIf}
!macroend

Section
  StrCpy $DshLegacyDesktop 0
  StrCpy $R0 ""
  StrCpy $R1 ""
  StrCpy $R2 ""
  StrCpy $R3 0
  StrCpy $R4 0
  !insertmacro ExpectInstall none 10
  StrCpy $R0 "${DSH_OLD_DIR}"
  StrCpy $R1 '"${DSH_OLD_UNINSTALL}" /currentuser'
  StrCpy $R2 "0.4.0-beta.11"
  StrCpy $R3 1
  StrCpy $R4 1
  !insertmacro ExpectInstall upgrade 11
  StrCpy $R4 0
  !insertmacro ExpectInstall manual 12
  StrCpy $R4 1
  StrCpy $R0 "D:\Other"
  !insertmacro ExpectInstall manual 13
  StrCpy $R0 "${DSH_OLD_DIR}"
  StrCpy $R2 "0.5.0-alpha.1"
  !insertmacro ExpectInstall manual 14
  StrCpy $R2 "0.4.0-beta.11"
  StrCpy $R1 '"${DSH_OLD_UNINSTALL}" /currentuser /extra'
  !insertmacro ExpectInstall manual 15
  StrCpy $R1 ""
  !insertmacro ExpectInstall manual 16
  StrCpy $0 '"${DSH_OLD_EXE}"'
  !insertmacro ExpectStartup 1 20
  StrCpy $0 "${DSH_OLD_EXE}"
  !insertmacro ExpectStartup 1 21
  StrCpy $0 '"${DSH_OLD_EXE}" --other'
  !insertmacro ExpectStartup 0 22
  StrCpy $0 '"$LOCALAPPDATA\DSH Launcher\dsh-launcher.exe"'
  !insertmacro ExpectStartup 0 23
  StrCpy $0 '"$LOCALAPPDATA\Programs\DeepSeek Harness\DeepSeek Harness.exe"'
  !insertmacro ExpectStartup 0 24
  StrCpy $0 '"D:\Other\DSH Launcher.exe"'
  !insertmacro ExpectStartup 0 25
  SetErrorLevel 0
SectionEnd
