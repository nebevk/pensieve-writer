; What the uninstaller's box deletes (ARCH-43). Ticked, Tauri's own uninstaller deletes the app's whole folder, and
; her writing can be in there: a project (a new one while the library folder can't be written to, a book from before
; the library, or the old copy of one moved into it) and rescue copies of words that couldn't be saved (SV-14). So
; Tauri's deleting is left out, and the settings and the copies of deleted writings are deleted here, by name. The
; folder itself goes only once nothing is left in it, and a message says when her writing stays.

; Should a later Tauri rename what this uses, the build must stop, not make an uninstaller that deletes it all.
; 6000 is an unknown name, 6001 a variable never set, as BoxTicked would be if the first macro were not used.
; $DeleteAppDataCheckboxState is checked only by being set below: NSIS reads an unknown one as
; $DeleteAppDataCheckbox and the word State, without a warning.
!pragma warning error 6000
!pragma warning error 6001

Var BoxTicked

!macro NSIS_HOOK_PREUNINSTALL
  StrCpy $BoxTicked 0
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    StrCpy $BoxTicked 1
    StrCpy $DeleteAppDataCheckboxState 0
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $BoxTicked = 1
    SetShellVarContext current
    ; As Tauri's own does: the installer's keys and the window's data.
    DeleteRegKey SHCTX "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty SHCTX "${MANUKEY}"
    RmDir /r "$LOCALAPPDATA\${BUNDLEID}"
    ; The settings, with what a write cut short leaves (project.rs), and the copies of deleted writings (kept.rs).
    Delete "$APPDATA\${BUNDLEID}\prefs.json*"
    RmDir /r "$APPDATA\${BUNDLEID}\Kept copies\Deleted writings"
    ; Without /r: only if empty.
    RmDir "$APPDATA\${BUNDLEID}\Kept copies\Rescue"
    RmDir "$APPDATA\${BUNDLEID}\Kept copies"
    RmDir "$APPDATA\${BUNDLEID}"
    ${If} ${FileExists} "$APPDATA\${BUNDLEID}\pensieve.db"
      MessageBox MB_OK|MB_ICONINFORMATION "$(projectStays)" /SD IDOK
    ${EndIf}
    ${If} ${FileExists} "$APPDATA\${BUNDLEID}\Kept copies\Rescue\*.json"
      MessageBox MB_OK|MB_ICONINFORMATION "$(wordsStay)" /SD IDOK
    ${EndIf}
  ${EndIf}
!macroend
