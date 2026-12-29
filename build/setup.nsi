; Image Markup installer. VER comes from src/package.json, see build.mjs.
Unicode true
!cd ".."
!include MUI2.nsh
!include LogicLib.nsh
!include x64.nsh
!define APP "Image Markup"
!define EXE "Image Markup.exe"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\ImageMarkup"
!define DIR "$LOCALAPPDATA\Programs\Image Markup"
Name "${APP}"
OutFile "out/Image-Markup-Setup-${VER}.exe"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ManifestDPIAware true
VIProductVersion "${VER}.0"
VIAddVersionKey ProductName "${APP}"
VIAddVersionKey FileDescription "${APP} Setup"
VIAddVersionKey FileVersion "${VER}"
VIAddVersionKey LegalCopyright "Copyright (C) 2026 Hadi"
!define MUI_ICON "src/icon.ico"
!define MUI_UNICON "src/icon.ico"
!define MUI_WELCOMEPAGE_TITLE "Install ${APP}"
!define MUI_WELCOMEPAGE_TEXT "View and mark up images: arrows, circles, text, blur, crop and resize.$\r$\n$\r$\nIt installs for your Windows account only, so no administrator password is needed.$\r$\n$\r$\nClick Install to continue."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_SHOWREADME
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Choose it as the default image viewer (opens Windows Settings)"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION defaults
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE English

Function defaults
  ExecShell "open" "ms-settings:defaultapps?registeredAppUser=Image%20Markup"
FunctionEnd

!macro closed un
Function ${un}closed
  again:
  IfFileExists "$INSTDIR\${EXE}" 0 ok
  ClearErrors
  FileOpen $0 "$INSTDIR\${EXE}" a
  IfErrors busy
  FileClose $0
  Goto ok
  busy:
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${APP} is open. Save your work, close it, then click Retry." /SD IDCANCEL IDRETRY again
  SetErrorLevel 2
  Quit
  ok:
FunctionEnd
!macroend
!insertmacro closed ""
!insertmacro closed "un."

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "${APP} needs 64-bit Windows 10 or 11." /SD IDOK
    Abort
  ${EndIf}
  StrCpy $INSTDIR "${DIR}"
FunctionEnd

!macro ext E
  WriteRegStr HKCU "Software\Classes\.${E}\OpenWithProgids" "ImageMarkup.Image" ""
  WriteRegStr HKCU "Software\ImageMarkup\Capabilities\FileAssociations" ".${E}" "ImageMarkup.Image"
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".${E}" ""
!macroend
!macro unext E
  DeleteRegValue HKCU "Software\Classes\.${E}\OpenWithProgids" "ImageMarkup.Image"
!macroend
!macro all M
  !insertmacro ${M} jpg
  !insertmacro ${M} jpeg
  !insertmacro ${M} jfif
  !insertmacro ${M} png
  !insertmacro ${M} bmp
  !insertmacro ${M} webp
  !insertmacro ${M} avif
!macroend

Section
  Call closed
  RMDir /r "${DIR}"
  SetOutPath "$INSTDIR"
  File /r "out/Image Markup-win32-x64/*"
  File "/oname=License GPL-3.0.txt" "LICENSE"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}"

  WriteRegStr HKCU "Software\Classes\ImageMarkup.Image" "" "Image"
  WriteRegStr HKCU "Software\Classes\ImageMarkup.Image\Application" "ApplicationName" "${APP}"
  WriteRegStr HKCU "Software\Classes\ImageMarkup.Image\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\ImageMarkup.Image\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}" "FriendlyAppName" "${APP}"
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\ImageMarkup\Capabilities" "ApplicationName" "${APP}"
  WriteRegStr HKCU "Software\ImageMarkup\Capabilities" "ApplicationDescription" "View and mark up images"
  WriteRegStr HKCU "Software\ImageMarkup\Capabilities" "ApplicationIcon" "$INSTDIR\${EXE},0"
  !insertmacro all ext
  WriteRegStr HKCU "Software\RegisteredApplications" "${APP}" "Software\ImageMarkup\Capabilities"

  WriteRegStr HKCU "${UN}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${UN}" "Publisher" "${APP}"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${UN}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UN}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section Uninstall
  StrCpy $INSTDIR "${DIR}"
  Call un.closed
  RMDir /r "${DIR}"
  RMDir /r "$APPDATA\Image Markup"
  Delete "$SMPROGRAMS\${APP}.lnk"
  Delete "$DESKTOP\${APP}.lnk"
  !insertmacro all unext
  DeleteRegKey HKCU "Software\Classes\ImageMarkup.Image"
  DeleteRegKey HKCU "Software\Classes\Applications\${EXE}"
  DeleteRegKey HKCU "Software\ImageMarkup"
  DeleteRegValue HKCU "Software\RegisteredApplications" "${APP}"
  DeleteRegKey HKCU "${UN}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
