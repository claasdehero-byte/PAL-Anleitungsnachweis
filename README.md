# Praxisanleitung Tracker (PAL Tracker) – Station MIN-148

[English Version below](#english-version)

Ein digitales Tool zur Verwaltung und Dokumentation der Praxisanleitung für Auszubildende und Studierende in der Pflege, speziell konzipiert für die Station **MIN-148 (Pulmologie u. Infektiologie)** der Charité (oder ähnliche klinische Umgebungen).

## Features

- **Azubi-Verwaltung**: Einfaches Hinzufügen und Verwalten von Auszubildenden und Studierenden mit Semester-Angabe und Farbkennzeichnung.
- **Kalender-Board**: Visuelle Übersicht der Einsätze inkl. Markierungen für geplante und erledigte Gespräche (Einführungs-, Zwischen-, Abschlussgespräch).
- **Arbeitsaufträge**: Tracking von spezifischen pflegerischen Aufgaben basierend auf den LAGeSo-Vorgaben.
- **Automatischer Anleitungsnachweis**: Generierung und PDF-Export von formkonformen Nachweisdokumenten inkl. Berechnung der Anleitungsstunden (15%-Regel).
- **Tagesbeurteilung**: Erfassung von Feedback nach Schichten.
- **Backend-Integration**: Optionale Anbindung an Google Sheets via Google Apps Script für Team-Kollaboration.

## Installation & Setup

1. **Lokal ausführen**:
   - Lade das Repository herunter.
   - Öffne die `index.html` in einem modernen Browser. 
   - Das Tool speichert Daten primär im `localStorage` deines Browsers.

2. **Google Sheets Integration (Optional)**:
   - Erstelle ein Google Sheet und richte die Tabellenblätter `Auszubildende`, `Gespraeche`, `Arbeitsaufträge`, `Anleitungsnachweise` und `AnleitungsEintraege` ein.
   - Kopiere den Inhalt aus `apps-script/Code.gs` in ein neues Google Apps Script Projekt (Erweiterungen -> Apps Script).
   - Veröffentliche das Script als Web-App ("Deployment") und konfiguriere die URL in der `main.js`.

---

# English Version

## Praxisanleitung Tracker (Mentorship Tracker) – Ward MIN-148

A digital tool for managing and documenting clinical mentorship for nursing students and trainees, specifically designed for ward **MIN-148 (Pulmonology & Infectious Diseases)** or similar clinical settings.

## Features

- **Student Management**: Easily add and manage trainees with semester tracking and color-coding.
- **Calendar Board**: Visual overview of rotations including markers for scheduled and completed interviews (Introductory, Intermediate, Final).
- **Assignments**: Track specific nursing tasks based on regional health authority (LAGeSo) requirements.
- **Automated Mentorship Documentation**: Generate and export PDF documents, including automatic calculation of mentorship hours (15% requirement).
- **Daily Evaluations**: Record feedback for each shift.
- **Backend Integration**: Optional Google Sheets sync via Google Apps Script for team collaboration.

## Setup

1. **Run Locally**:
   - Download the repository.
   - Open `index.html` in a modern browser.
   - The tool uses `localStorage` for primary data persistence.

2. **Google Sheets Integration (Optional)**:
   - Follow instructions in the `apps-script/Code.gs` header to set up the backend.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
