import type { MessageKey } from "./en";

/**
 * German catalogue. The type requires every key of en.ts, so a missing translation fails the check.
 * Uses the formal „Sie“, the usual form for business software. Terms: Lauf (run), Aufgabe (task),
 * Schritt (step), Prozess (process).
 */
export const de: Record<MessageKey, string> = {
  "common.loading": "Wird geladen…",
  "common.working": "Wird bearbeitet…",
  "common.cancel": "Abbrechen",
  "common.choose": "Auswählen…",
  "common.loadMore": "Mehr laden",
  "common.due": "fällig bis {date}",
  "common.fixFields": "Bitte korrigieren Sie die markierten Felder.",
  "common.accessCheck":
    "Ihr Zugriff konnte nicht geprüft werden. Versuchen Sie es gleich noch einmal.",

  "error.generic": "Etwas ist schiefgelaufen.",
  "error.requestFailed": "Anfrage fehlgeschlagen ({status})",

  "nav.processes": "Prozesse",
  "nav.webhooks": "Webhooks",
  "nav.admin": "Verwaltung",
  "nav.signOut": "Abmelden",
  "nav.liveUpdates": "Live-Aktualisierung: {state}",
  "connection.connecting": "Verbinde",
  "connection.connected": "Verbunden",
  "connection.disconnected": "Getrennt",

  "settings.theme": "Design",
  "settings.toastDuration": "Dauer der Meldungen",
  "settings.toastSeconds": "Meldungen {seconds} s",
  "settings.language": "Sprache",
  "settings.browserLanguage": "Wie im Browser",
  "theme.dark": "Dunkelgrau",
  "theme.light": "Schwarz auf Weiß",
  "theme.midnight": "Weiß auf Schwarz",
  "toast.dismiss": "Schließen",

  "login.title": "Anmelden",
  "login.sso": "Mit Single Sign-on anmelden",
  "login.username": "Benutzername",
  "login.password": "Passwort",
  "login.signingIn": "Anmeldung läuft…",
  "login.submit": "Anmelden",
  "login.noMethod":
    "Für diese Installation ist keine Anmeldemethode eingerichtet.",
  "login.invalid": "Benutzername oder Passwort sind nicht korrekt.",
  "login.rateLimited":
    "Zu viele Versuche. Warten Sie einige Minuten und versuchen Sie es dann erneut.",
  "login.failed": "Anmeldung fehlgeschlagen. Versuchen Sie es erneut.",
  "login.signedOut": "Sie sind abgemeldet.",

  "dashboard.title": "Übersicht",
  "dashboard.waiting": "Wartet auf Sie",
  "dashboard.refresh": "Aktualisieren",
  "dashboard.nothingWaiting": "Nichts wartet auf Sie.",
  "dashboard.start": "Einen Prozess starten",
  "dashboard.runs": "Läufe, die Sie sehen",
  "dashboard.loadFailed": "Ihre Übersicht konnte nicht geladen werden.",

  "runs.lists": "Listen der Läufe",
  "runs.current": "Aktuell",
  "runs.completed": "Abgeschlossen",
  "runs.archived": "Archiviert",
  "runs.noCurrent": "Keine aktuellen Läufe.",
  "runs.noCompleted": "Keine abgeschlossenen Läufe.",
  "runs.noArchived": "Keine archivierten Läufe.",
  "runs.startedAt": "{status} · gestartet {time}",
  "runs.namedStart": "{process}, gestartet {time}",
  "reason.required": "Geben Sie eine Begründung ein.",
  "reason.tooLong": "Verwenden Sie höchstens {max} Zeichen.",
  "reason.nul": "Die Begründung darf kein NUL-Zeichen enthalten.",
  "runs.noOpenSteps": "Keine offenen Schritte",
  "runs.waitingOn": "wartet auf {names}",
  "runs.nobody": "niemand",
  "runs.loadFailed": "Läufe konnten nicht geladen werden.",
  "runs.status.running": "Läuft",
  "runs.status.completed": "Abgeschlossen",
  "runs.status.cancelled": "Abgebrochen",
  "runs.status.archived": "Archiviert",

  "task.fallbackName": "Aufgabe",
  "task.runLine": "Lauf {id} · {status}",
  "task.due": "Fällig bis {date}",
  "task.inputs": "Eingaben",
  "task.inputsHint":
    "Frühere Antworten, nur zum Lesen. Sie werden nicht in das Formular übernommen.",
  "task.notWaiting": "Diese Aufgabe wartet nicht mehr auf Sie.",
  "task.useCli":
    "{reason} Senden Sie diesen Schritt mit der Kommandozeile: prozesswerk tasks submit.",
  "task.submit": "Absenden",
  "task.submitting": "Wird gesendet…",
  "task.doneDefault": "Gesendet.",
  "task.conflict":
    "Die Aufgabe hat sich geändert, oder diese Eingabe steht im Widerspruch zu einer früheren. Sie wurde neu geladen. Prüfen Sie sie und senden Sie sie erneut.",
  "task.notActor": "Sie sind für diese Aufgabe nicht vorgesehen.",
  "task.failed": "Das Senden ist fehlgeschlagen. Versuchen Sie es erneut.",
  "task.notFound":
    "Diese Aufgabe wurde nicht gefunden, oder Sie können sie nicht sehen.",
  "task.loadFailed": "Diese Aufgabe konnte nicht geladen werden.",
  "task.inputsUnavailable":
    "Die Eingaben sind vorübergehend nicht verfügbar. Versuchen Sie es gleich noch einmal.",
  "task.inputsFailed":
    "Die Eingaben für diese Aufgabe konnten nicht geladen werden.",

  "start.title": "{name} starten",
  "start.name": "Name (optional)",
  "start.submit": "Lauf starten",
  "start.starting": "Wird gestartet…",
  "start.cli": "{reason} Starten Sie diese Definition mit der Kommandozeile.",
  "start.notAllowed": "Sie dürfen diese Definition nicht starten.",
  "start.conflict":
    "Diese Eingabe steht im Widerspruch zu einer früheren. Prüfen Sie das Formular und starten Sie erneut.",
  "start.failed":
    "Der Lauf konnte nicht gestartet werden. Versuchen Sie es erneut.",
  "start.notFound": "Dieser Prozess wurde nicht gefunden.",
  "start.loadFailed": "Dieser Prozess konnte nicht geladen werden.",

  "run.title": "Lauf",
  "run.name": "Name",
  "run.noName": "Keiner",
  "run.status": "Status",
  "run.started": "Gestartet",
  "run.completed": "Abgeschlossen",
  "run.openSteps": "Offene Schritte",
  "run.noOpenSteps": "Keine offenen Schritte.",
  "run.waitingOn": "Wartet auf {names}",
  "run.newName": "Neuer Name",
  "run.save": "Name speichern",
  "run.saving": "Wird gespeichert…",
  "run.nameRule": "Geben Sie 1 bis 120 Zeichen ein, die nicht leer sind.",
  "run.onlyStarter":
    "Nur die Person, die den Lauf gestartet hat, kann ihn umbenennen.",
  "run.renameFailed":
    "Der Lauf konnte nicht umbenannt werden. Versuchen Sie es erneut.",
  "run.refTitle": "Referenzdaten",
  "run.refHint": "Nur zum Lesen. Die Werte werden in kein Formular übernommen.",
  "run.nothingToShow": "Nichts anzuzeigen.",
  "run.noRecord": "Für diesen Schritt gibt es keinen Eintrag.",
  "run.notFound":
    "Dieser Lauf wurde nicht gefunden, oder Sie können ihn nicht sehen.",
  "run.loadFailed": "Dieser Lauf konnte nicht geladen werden.",
  "run.refForbidden":
    "Sie können die Referenzdaten für diesen Lauf nicht sehen.",
  "run.refUnavailable":
    "Die Referenzdaten sind vorübergehend nicht verfügbar. Versuchen Sie es gleich noch einmal.",
  "run.refFailed": "Die Referenzdaten konnten nicht geladen werden.",

  "form.unsupportedLayout":
    "Dieses Formular hat einen Aufbau, den Werkbank noch nicht anzeigen kann.",
  "form.unsupportedField":
    "Das Feld „{name}“ verwendet einen Typ, den Werkbank noch nicht anzeigen kann.",
  "form.error.required": "Dieses Feld ist erforderlich.",
  "form.error.maxLength": "Dieser Wert ist zu lang.",
  "form.error.minimum": "Dieser Wert ist zu klein.",
  "form.error.maximum": "Dieser Wert ist zu groß.",
  "form.error.enum": "Wählen Sie eine der aufgeführten Optionen.",
  "form.error.enter": "Geben Sie einen gültigen Wert ein.",
  "form.error.notMember":
    "Die hier gewählte Person ist nicht mehr verfügbar. Laden Sie die Seite neu und wählen Sie erneut.",
  "form.error.unexpected": "Dieses Feld gehört nicht zum Formular.",
  "form.error.invalid": "Dieser Wert ist nicht gültig.",

  "password.hint": "Mindestens {count} Zeichen.",
  "password.hintOne": "Mindestens 1 Zeichen.",
  "password.tooShort": "Das Passwort ist zu kurz. {hint}",

  "admin.title": "Verwaltung",
  "admin.onlyAdmins": "Nur für Administratorinnen und Administratoren.",
  "admin.tabUsers": "Benutzer und Gruppen",
  "admin.tabDefinitions": "Definitionen",
  "admin.tabRuns": "Läufe",

  "adminRun.title": "Lauf {id}",
  "adminRun.meta": "{status} · Version {revision} · gestartet {time}",
  "adminRun.cancel": "Lauf abbrechen",
  "adminRun.archive": "Lauf archivieren",
  "adminRun.cancelTitle": "Diesen Lauf abbrechen?",
  "adminRun.cancelMessage":
    "Der Lauf wird beendet, und seine wartenden Aufgaben werden geschlossen. Danach kann kein Schritt mehr darin erfasst werden. Ein Abbruch kann nicht rückgängig gemacht werden.",
  "adminRun.cancelReason": "Begründung, wird im Verlauf des Laufs gespeichert",
  "adminRun.cancelled": "Lauf abgebrochen.",
  "adminRun.archiveTitle": "Diesen Lauf archivieren?",
  "adminRun.archiveMessage":
    "Der Lauf verschwindet aus der Standardliste. Seine Ereignisse bleiben erhalten, und er erscheint auf der Seite der Läufe unter „Archiviert“.",
  "adminRun.archived": "Lauf archiviert.",
  "adminRun.failNotRunning":
    "Dieser Lauf läuft nicht mehr und kann daher nicht abgebrochen werden. Er wurde neu geladen.",
  "adminRun.failNotCancelled":
    "Nur ein abgebrochener Lauf kann archiviert werden. Dieser Lauf ist nicht abgebrochen. Er wurde neu geladen.",
  "adminRun.failAlreadyArchived":
    "Dieser Lauf ist bereits archiviert. Er wurde neu geladen.",
  "adminRun.failConflict":
    "Der Lauf hat sich geändert, oder diese Anfrage steht im Widerspruch zu einer früheren. Er wurde neu geladen. Prüfen Sie ihn und versuchen Sie es erneut.",
  "adminRun.failForbidden":
    "Nur Administratorinnen und Administratoren können einen Lauf abbrechen oder archivieren.",
  "adminRun.failRejected":
    "Die Begründung wurde vom Server abgelehnt. Prüfen Sie sie und versuchen Sie es erneut.",
  "adminRun.failGeneric":
    "Dieser Lauf konnte nicht geändert werden. Versuchen Sie es erneut.",
  "adminRun.openTasks": "Offene Aufgaben",
  "adminRun.noOpenTasks": "Keine offenen Aufgaben.",
  "adminRun.record": "Erfassen als {name}",
  "adminRun.recordExplain":
    "Dieser Schritt wird in Ihrem Namen für {name} als erledigt erfasst. {name} meldet sich dafür nicht an und erhält kein Token.",
  "adminRun.useCli":
    "{reason} Verwenden Sie für diesen Schritt die Kommandozeile.",
  "adminRun.reasonLabel": "Begründung (erforderlich)",
  "adminRun.recording": "Wird erfasst…",
  "adminRun.recordFor": "Erfassen für {name}",
  "adminRun.recorded": "Für {name} erfasst.",
  "adminRun.conflict":
    "Der Lauf hat sich geändert, oder diese Erfassung steht im Widerspruch zu einer früheren. Er wurde neu geladen. Prüfen Sie ihn und erfassen Sie erneut.",
  "adminRun.proxyForbidden":
    "Dieser Schritt erlaubt keine Erfassung für andere, oder Sie sind keine Administratorin bzw. kein Administrator.",
  "adminRun.recordFailed":
    "Der Schritt konnte nicht erfasst werden. Versuchen Sie es erneut.",
  "adminRun.moreFailed":
    "Weitere Aufgaben konnten nicht geladen werden. Versuchen Sie es erneut.",

  "users.usersHeading": "Benutzer",
  "users.usersTable": "Benutzer und ihre Gruppen",
  "users.colName": "Name",
  "users.colGroups": "Gruppen",
  "users.colAccount": "Konto",
  "users.nameRule":
    "Der Name muss 1 bis 255 Zeichen lang sein und darf keine Steuer- oder unsichtbaren Zeichen enthalten.",
  "users.nameHelp":
    "Enter speichert. Escape bricht ab. 1 bis 255 Zeichen, keine Steuer- oder unsichtbaren Zeichen.",
  "users.noLocalLogin":
    "Dieses Konto hat keine lokale Anmeldung, daher stammt der Name vom Identitätsanbieter.",
  "users.clickToRename": "Klicken, um umzubenennen",
  "users.displayNameOf": "Anzeigename von {name}",
  "users.groupsOf": "Gruppen von {name}",
  "users.addGroup": "Gruppe hinzufügen",
  "users.fromSignIn": "aus der Anmeldung",
  "users.deactivated": "deaktiviert",
  "users.deactivatedState": "Deaktiviert",
  "users.reactivate": "{name} reaktivieren",
  "users.deactivate": "{name} deaktivieren",
  "users.changePassword": "Passwort von {name} ändern",
  "users.newPasswordFor": "Neues Passwort für {name}",
  "users.savePassword": "Passwort speichern",
  "users.username": "Benutzername",
  "users.password": "Passwort",
  "users.addUser": "Benutzer hinzufügen",
  "users.groupsHeading": "Gruppen",
  "users.groupsTable": "Gruppen und ihre Mitglieder",
  "users.colMembers": "Mitglieder",
  "users.colGroup": "Gruppe",
  "users.membersOf": "Mitglieder von {name}",
  "users.addMember": "Mitglied hinzufügen",
  "users.memberDeactivated": "{name} (deaktiviert)",
  "users.administratorsProtected":
    "Die Gruppe Administratoren kann nicht gelöscht werden.",
  "users.delete": "{name} löschen",
  "users.groupName": "Gruppenname",
  "users.addGroupButton": "Gruppe hinzufügen",
  "users.membershipOne": "1 Mitgliedschaft",
  "users.membershipMany": "{count} Mitgliedschaften",
  "users.deactivateTitle": "{name} deaktivieren?",
  "users.deactivateMessage":
    "Die Sitzungen enden, und die Person kann sich nicht mehr anmelden. Ihr Verlauf bleibt in jedem Lauf erhalten. Das Konto kann nicht gelöscht werden, weil der Verlauf erhalten bleiben muss.",
  "users.deactivateReason": "Begründung, wird beim Konto gespeichert",
  "users.deactivateConfirm": "Deaktivieren",
  "users.deactivatedDone": "{name} deaktiviert.",
  "users.reactivated": "{name} reaktiviert.",
  "users.added": "{group} hinzugefügt.",
  "users.removed": "Aus {group} entfernt.",
  "users.noChange": "Keine Änderung.",
  "users.renamed": "Der Anzeigename wurde geändert.",
  "users.passwordChanged": "Das Passwort von {name} wurde geändert.",
  "users.deleteTitle": "{name} löschen?",
  "users.deleteMessage":
    "Dies entfernt die Gruppe und ihre {memberships}. Das kann nicht rückgängig gemacht werden.",
  "users.deleteConfirm": "Gruppe löschen",
  "users.deleted": "{name} gelöscht.",
  "users.created": "{name} angelegt.",
  "users.groupCreated": "Gruppe {name} angelegt.",
  "users.reason.group_in_use":
    "Eine bereitgestellte Definition nennt diese Gruppe, daher kann sie nicht gelöscht werden.",
  "users.reason.group_protected":
    "Die Gruppe Administratoren kann nicht gelöscht werden.",
  "users.reason.user_has_waiting_tasks":
    "Diese Person hat noch wartende Aufgaben. Schließen Sie diese zuerst ab oder übertragen Sie sie.",
  "users.reason.last_active_administrator":
    "Dies ist die letzte aktive Administratorin bzw. der letzte aktive Administrator.",
  "definitions.none": "Es sind noch keine Definitionen bereitgestellt.",
  "definitions.inspect": "Ansehen oder starten",
  "definitions.loadFailed": "Definitionen konnten nicht geladen werden.",
  "definitions.version": "{name} · Version {version}",
  "definitions.listVersion": " · Version {version}",
  "definitions.fileFailed": "Die Datei konnte nicht geladen werden.",
  "definitions.notFound": "Diese Definition wurde nicht gefunden.",
  "definitions.loadOneFailed": "Diese Definition konnte nicht geladen werden.",
  "definitions.start": "Start",
  "definitions.bundle": "Paket",
  "definitions.participants": "Beteiligte",
  "definitions.noneDeclared": "Keine angegeben",
  "definitions.diagramHeading": "Prozessdiagramm",
  "definitions.readOnlyPrefix":
    "Nur zum Lesen. Der BPMN-Text steht unter Gespeicherte Dateien. Zum Ändern",
  "definitions.editProcess": "diesen Prozess bearbeiten",
  "definitions.loadingDiagram": "Diagramm wird geladen…",
  "definitions.storedFiles": "Gespeicherte Dateien",
  "definitions.downloadBundle": "Paket herunterladen (.zip)",
  "definitions.showBpmn": "BPMN anzeigen",
  "definitions.startRun": "Einen Lauf starten",
};
