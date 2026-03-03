/**
 * State Management
 */
let state = {
    students: [],
    selectedStudentId: null,
    currentDate: new Date(),
};

// let isOnline = false; // Google Sheets disabled

/**
 * Utility: Format date to dd.mm.yyyy
 * Works with ISO strings, Date objects, and German dd.mm.yyyy strings.
 */
function formatDate(dateStr) {
    if (!dateStr) return '---';
    try {
        // If it's already in German format dd.mm.yyyy, just return or normalize
        if (typeof dateStr === 'string' && /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.test(dateStr)) {
            return dateStr;
        }

        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return '---';
        return d.toLocaleDateString('de-DE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
    } catch (e) {
        return '---';
    }
}

// ========================================
// Persistence — Hybrid (Google Sheets + localStorage)
// ========================================

/**
 * Save state to localStorage (always, as cache).
 */
const saveToLocalStorage = () => {
    const s = { ...state, currentDate: state.currentDate.toISOString() };
    localStorage.setItem('praxisanleiterTracker', JSON.stringify(s));
};

/**
 * Save all state — local only.
 */
async function saveState(studentToSync = null) {
    saveToLocalStorage();
}

const loadFromLocalStorage = () => {
    // Check both old and new localStorage keys for backward compatibility
    const saved = localStorage.getItem('praxisanleiterTracker') || localStorage.getItem('azubi_tracker_state');
    if (saved) {
        let parsed = JSON.parse(saved);

        // Data Migration for MIN-148 structure
        if (parsed.students) {
            parsed.students = parsed.students.map(s => {
                // Migration: name -> vorname/nachname
                if (s.name && (!s.vorname || !s.nachname)) {
                    // Filter out literal 'undefined' strings
                    const parts = s.name.split(' ').filter(p => p !== 'undefined' && p !== 'null' && p !== '');
                    s.vorname = s.vorname || parts[0] || 'Unbekannt';
                    s.nachname = s.nachname || (parts.length > 1 ? parts.slice(1).join(' ') : 'Azubi');
                }

                // Cleanup: Check if fields are literal "undefined" strings
                if (s.vorname === 'undefined' || !s.vorname) s.vorname = 'Unbekannt';
                if (s.nachname === 'undefined' || !s.nachname) s.nachname = 'Azubi';

                // Migration: color -> farbe
                if (s.color && !s.farbe) {
                    s.farbe = s.color;
                }

                // Migration: milestones -> gespraeche
                if (s.milestones && !s.gespraeche) {
                    s.gespraeche = {
                        einfuehrung: { erledigt: s.milestones.intro || false, datum: '', praxisanleiter: '', notizen: '' },
                        zwischen: { erledigt: s.milestones.intermediate || false, datum: '', praxisanleiter: '', notizen: '' },
                        abschluss: { erledigt: s.milestones.final || false, datum: '', praxisanleiter: '', notizen: '' }
                    };
                }

                // Ensure essential structures exist
                if (!s.gespraeche) {
                    s.gespraeche = {
                        einfuehrung: { erledigt: false, datum: '', praxisanleiter: '', notizen: '' },
                        zwischen: { erledigt: false, datum: '', praxisanleiter: '', notizen: '' },
                        abschluss: { erledigt: false, datum: '', praxisanleiter: '', notizen: '' }
                    };
                }

                // Expansion: Add geplantAm fields if missing
                if (!s.gespraeche.zwischen.geplantAm) s.gespraeche.zwischen.geplantAm = '';
                if (!s.gespraeche.abschluss.geplantAm) s.gespraeche.abschluss.geplantAm = '';

                if (!s.arbeitsauftraege) s.arbeitsauftraege = [];
                if (!s.id) s.id = Date.now().toString() + Math.random();

                // Migration: lehrjahr -> semester
                if (s.lehrjahr !== undefined && s.semester === undefined) {
                    s.semester = s.lehrjahr;
                }
                if (s.semester === undefined) s.semester = 1;

                // Expansion: Anleitungsnachweis
                if (!s.anleitungsnachweis) {
                    s.anleitungsnachweis = {
                        bereich: "MIN-148 Pulmologie u. Infektiologie",
                        monat_jahr: "",
                        kurs_nr: "",
                        bemerkung: "",
                        eintraege: []
                    };
                }

                // Expansion: Personentyp (Azubi/Studi)
                if (!s.personType) {
                    s.personType = 'Azubi';
                }

                // Expansion: Beurteilungen
                if (!s.beurteilungen) {
                    s.beurteilungen = [];
                }

                return s;
            });
        }

        state = {
            ...parsed,
            currentDate: new Date(parsed.currentDate || new Date())
        };
    }
};

/**
 * UI Selectors
 */
const studentList = document.getElementById('student-list');
const addStudentBtn = document.getElementById('add-student-btn');
const studentModal = document.getElementById('student-modal');
const saveStudentBtn = document.getElementById('save-student');
const cancelStudentBtn = document.getElementById('cancel-student');

// Modal Fields
const studentVorname = document.getElementById('student-vorname');
const studentNachname = document.getElementById('student-nachname');
const studentStart = document.getElementById('student-start');
const studentEnde = document.getElementById('student-ende');
const studentSemester = document.getElementById('student-semester');
const studentType = document.getElementById('student-type');
const colorOptions = document.querySelectorAll('.color-option');

// Content Areas
const monthDisplay = document.getElementById('month-display');
const calendarGrid = document.getElementById('calendar-grid');
const milestoneSection = document.getElementById('milestone-section');
const activeStudentBadge = document.getElementById('active-student-badge');
const activeStudentName = document.getElementById('active-student-name');
const prevMonthBtn = document.getElementById('prev-month');
const nextMonthBtn = document.getElementById('next-month');

// Confirm Modal Selectors
const confirmModal = document.getElementById('confirm-modal');
const confirmTitle = document.getElementById('confirm-title');
const confirmMessage = document.getElementById('confirm-message');
const confirmOk = document.getElementById('confirm-ok');
const confirmCancel = document.getElementById('confirm-cancel');

/**
 * Confirm Dialog Logic
 */
let confirmCallback = null;

const openConfirmModal = (title, message, callback) => {
    confirmTitle.textContent = title;
    confirmMessage.textContent = message;
    confirmCallback = callback;
    confirmModal.classList.remove('hidden');
};

const closeConfirmModal = () => {
    confirmModal.classList.add('hidden');
    confirmCallback = null;
};

confirmOk.onclick = () => {
    if (confirmCallback) confirmCallback();
    closeConfirmModal();
};

confirmCancel.onclick = closeConfirmModal;

// Milestones Details
const checkIntro = document.getElementById('check-intro');
const introDate = document.getElementById('intro-date');
const introMentor = document.getElementById('intro-mentor');
const introNotes = document.getElementById('intro-notes');

const checkIntermediate = document.getElementById('check-intermediate');
const interGeplant = document.getElementById('intermediate-geplant');
const interDate = document.getElementById('intermediate-date');
const interMentor = document.getElementById('intermediate-mentor');
const interNotes = document.getElementById('intermediate-notes');

const checkFinal = document.getElementById('check-final');
const finalGeplant = document.getElementById('final-geplant');
const finalDate = document.getElementById('final-date');
const finalMentor = document.getElementById('final-mentor');
const finalNotes = document.getElementById('final-notes');

// Assignments
const assignmentList = document.getElementById('assignment-list');
const assignmentDropdown = document.getElementById('assignment-dropdown');
const addAssignmentBtn = document.getElementById('add-assignment-btn');

// Progress
const progressBarFill = document.getElementById('progress-bar-fill');
const progressText = document.getElementById('progress-text');

// Actions
const saveAllBtn = document.getElementById('save-all-btn');
const exportPdfBtn = document.getElementById('export-pdf-btn');

// Anleitungsnachweis Selectors
const openDocBtn = document.getElementById('open-doc-btn');
const docModal = document.getElementById('doc-modal');
const closeDocBtn = document.getElementById('close-doc-btn');
const saveDocBtn = document.getElementById('save-doc-btn');
const printDocBtn = document.getElementById('print-doc-btn');
const addDocRowBtn = document.getElementById('add-doc-row-btn');
const docTableBody = document.getElementById('doc-table-body');

// Doc Form Fields
const docBereich = document.getElementById('doc-bereich');
const docStudentName = document.getElementById('doc-student-name');
const docMonatJahr = document.getElementById('doc-monat-jahr');
const docKursNr = document.getElementById('doc-kurs-nr');
const docBemerkung = document.getElementById('doc-bemerkung');

// Doc Stats
const statTotalMin = document.getElementById('stat-total-min');
const statTotalHrs = document.getElementById('stat-total-hrs');
const statWeeks = document.getElementById('stat-weeks');
const statSollHrs = document.getElementById('stat-soll-hrs');
const statSollMin = document.getElementById('stat-soll-min');
const docStatusMsg = document.getElementById('doc-status-msg');
const docProgressFill = document.getElementById('doc-progress-fill');

// Assessment Selectors
const assessmentList = document.getElementById('assessment-list');
const evalAssessor = document.getElementById('eval-assessor');
const evalDate = document.getElementById('eval-date');
const evalShift = document.getElementById('eval-shift');
const evalRating = document.getElementById('eval-rating');
const addEvalBtn = document.getElementById('add-eval-btn');
const printEvalsBtn = document.getElementById('print-evals-btn');

// Signature Pad Selectors
const signatureModal = document.getElementById('signature-modal');
const signaturePad = document.getElementById('signature-pad');
const closeSigBtn = document.getElementById('close-signature-modal');
const clearSigBtn = document.getElementById('clear-signature');
const cancelSigBtn = document.getElementById('cancel-signature');
const saveSigBtn = document.getElementById('save-signature');

// Situation Modal Selectors
const situationModal = document.getElementById('situation-modal');
const closeSituationBtn = document.getElementById('close-situation-modal');
const situationTextFull = document.getElementById('situation-text-full');
const cancelSituationBtn = document.getElementById('cancel-situation');
const saveSituationBtn = document.getElementById('save-situation');

/**
 * Helper Functions
 */
const getInitials = (vorname, nachname) => {
    const v = vorname ? vorname.charAt(0) : '?';
    const n = nachname ? nachname.charAt(0) : '?';
    return `${v}${n}`.toUpperCase();
};


/**
 * Student Functions
 */
let selectedColor = '#3b82f6';

colorOptions.forEach(opt => {
    opt.addEventListener('click', () => {
        colorOptions.forEach(o => o.classList.remove('active'));
        opt.classList.add('active');
        selectedColor = opt.dataset.color;
    });
});

const renderStudents = () => {
    studentList.innerHTML = '';
    state.students.forEach(student => {
        const li = document.createElement('li');
        li.className = `student-item ${state.selectedStudentId === student.id ? 'active' : ''}`;

        // Fallbacks for display and robustness
        const displayVorname = student.vorname || 'Unbekannt';
        const displayNachname = student.nachname || 'Azubi';
        const displayFarbe = student.farbe || '#3b82f6';
        const sem = student.semester || 1;
        const initials = getInitials(displayVorname, displayNachname);
        const personType = student.personType || 'Azubi';

        li.innerHTML = `
            <div class="student-color-circle" style="background-color: ${displayFarbe}"></div>
            <span class="student-name">
                ${displayVorname} ${displayNachname} (${initials}, ${personType})
                <span class="lj-badge lj-badge-${sem}" style="background-color: ${displayFarbe}">Sem. ${sem}</span>
            </span>
            <button class="delete-student" title="Löschen">✕</button>
        `;

        li.querySelector('.student-name').onclick = () => selectStudent(student.id);
        li.querySelector('.student-color-circle').onclick = () => selectStudent(student.id);

        li.querySelector('.delete-student').onclick = (e) => {
            e.stopPropagation();
            openConfirmModal(
                'Löschen bestätigen',
                `Möchten Sie Auszubildende(n) ${displayVorname} ${displayNachname} wirklich löschen?`,
                () => deleteStudent(student.id)
            );
        };

        studentList.appendChild(li);
    });
};

const deleteStudent = async (id) => {
    if (!id) return;
    const student = state.students.find(s => s.id === id);
    state.students = state.students.filter(s => s.id !== id);
    if (state.selectedStudentId === id) {
        state.selectedStudentId = null;
        milestoneSection.classList.add('hidden');
        activeStudentBadge.classList.add('hidden');
    }
    renderStudents();
    renderCalendar();
    saveToLocalStorage();
};

const selectStudent = (id) => {
    state.selectedStudentId = id;
    const student = state.students.find(s => s.id === id);

    if (student) {
        milestoneSection.classList.remove('hidden');
        activeStudentBadge.classList.remove('hidden');
        activeStudentName.textContent = `${student.vorname} ${student.nachname}`;

        // Update Milestones UI
        const loadMilestone = (type, data) => {
            document.getElementById(`check-${type}`).checked = data.erledigt || false;
            document.getElementById(`${type}-date`).value = data.datum || '';
            document.getElementById(`${type}-mentor`).value = data.praxisanleiter || '';
            document.getElementById(`${type}-notes`).value = data.notizen || '';

            const geplantEl = document.getElementById(`${type}-geplant`);
            if (geplantEl) geplantEl.value = data.geplantAm || '';
        };

        loadGespraeche(id);
        setupGespraecheListeners(id);

        renderAssignments();
        renderAssessments();
        updateProgressBar();
    } else {
        milestoneSection.classList.add('hidden');
        activeStudentBadge.classList.add('hidden');
    }

    renderStudents();
    renderCalendar();
    saveToLocalStorage();
};

const updateProgressBar = () => {
    const student = state.students.find(s => s.id === state.selectedStudentId);
    if (!student || !student.arbeitsauftraege) return;

    const total = student.arbeitsauftraege.length;
    const completed = student.arbeitsauftraege.filter(a => a.erledigt).length;
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

    progressBarFill.style.width = `${percentage}%`;
    progressText.textContent = `${completed}/${total} Arbeitsaufträge abgeschlossen (${percentage}%)`;

    // Color coding
    if (percentage <= 33) progressBarFill.style.backgroundColor = '#ef4444';
    else if (percentage <= 66) progressBarFill.style.backgroundColor = '#f59e0b';
    else progressBarFill.style.backgroundColor = '#10b981';
};

const addStudent = async () => {
    const vn = studentVorname.value.trim();
    const nn = studentNachname.value.trim();
    const start = studentStart.value;
    const end = studentEnde.value;
    const sem = studentSemester.value;
    const type = studentType.value;

    if (!vn || !nn || !start || !end || !sem || !type) {
        alert('Bitte alle Pflichtfelder ausfüllen!');
        return;
    }

    const newStudent = {
        id: Date.now().toString(),
        vorname: vn,
        nachname: nn,
        farbe: selectedColor,
        semester: parseInt(sem),
        personType: type,
        einsatzStart: start,
        einsatzEnde: end,
        gespraeche: {
            einfuehrung: { erledigt: false, datum: '', praxisanleiter: '', notizen: '' },
            zwischen: {
                geplantAm: '',
                erledigt: false, datum: '', praxisanleiter: '', notizen: ''
            },
            abschluss: {
                geplantAm: '',
                erledigt: false, datum: '', praxisanleiter: '', notizen: ''
            }
        },
        arbeitsauftraege: [],
        anleitungsnachweis: {
            bereich: "MIN-148 Pulmologie u. Infektiologie",
            monat_jahr: "",
            kurs_nr: "",
            bemerkung: "",
            eintraege: []
        },
        beurteilungen: [],
        createdAt: new Date().toISOString()
    };

    state.students.push(newStudent);
    studentModal.classList.add('hidden');

    // Reset form
    studentVorname.value = '';
    studentNachname.value = '';
    studentStart.value = '';
    studentEnde.value = '';
    studentSemester.value = '';
    studentType.value = 'Azubi';

    renderStudents();
    renderCalendar();
    saveToLocalStorage();

};

/**
 * Calendar Functions
 */
const renderCalendar = () => {
    const year = state.currentDate.getFullYear();
    const month = state.currentDate.getMonth();

    const monthNames = [
        "Januar", "Februar", "März", "April", "Mai", "Juni",
        "Juli", "August", "September", "Oktober", "November", "Dezember"
    ];

    monthDisplay.textContent = `${monthNames[month]} ${year}`;
    calendarGrid.innerHTML = '';

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const daysInMonth = lastDayOfMonth.getDate();
    let startingDay = firstDayOfMonth.getDay();
    if (startingDay === 0) startingDay = 7;
    startingDay--;

    // Helper to get date string for a day in current month
    const getDateString = (day) => {
        const mm = String(month + 1).padStart(2, '0');
        const dd = String(day).padStart(2, '0');
        return `${year}-${mm}-${dd}`;
    };

    // Add empty slots for the first week
    for (let i = 0; i < startingDay; i++) {
        const div = document.createElement('div');
        div.className = 'calendar-day other-month';
        calendarGrid.appendChild(div);
    }

    // Add actual days
    for (let i = 1; i <= daysInMonth; i++) {
        const div = document.createElement('div');
        div.className = 'calendar-day';
        const dateStr = getDateString(i);

        div.innerHTML = `<span class="day-number">${i}</span>`;

        const barContainer = document.createElement('div');
        barContainer.className = 'calendar-bar-container';

        // Check for students active on this day
        state.students.forEach(student => {
            if (dateStr >= student.einsatzStart && dateStr <= student.einsatzEnde) {
                const bar = document.createElement('div');
                bar.className = 'deployment-bar';
                bar.style.backgroundColor = student.farbe;
                bar.textContent = getInitials(student.vorname, student.nachname);
                bar.title = `${student.vorname} ${student.nachname}\n${formatDate(student.einsatzStart)} - ${formatDate(student.einsatzEnde)}`;
                bar.onclick = () => selectStudent(student.id);

                // NEU: Gesprächs-Marker hinzufügen
                renderGespraechsMarker(student, bar, dateStr);

                barContainer.appendChild(bar);
            }
        });
        div.appendChild(barContainer);
        calendarGrid.appendChild(div);
    }
};

/**
 * Milestone & Assignment Handlers
 */
/**
 * GESPRÄCHE - EVENT LISTENERS UND SPEICHERLOGIK
 */

// Funktion: Gespräch speichern
async function saveGespraech(azubiId, gespraechTyp) {
    console.log(`[Gespräche] Speichere ${gespraechTyp} für Azubi ${azubiId}`);

    const student = state.students.find(s => s.id === azubiId);
    if (!student) return;

    // Hole Formular-Werte
    const typeMap = {
        'Einführung': 'einfuehrung',
        'Zwischen': 'zwischen',
        'Abschluss': 'abschluss'
    };
    const formId = `gespraech-${typeMap[gespraechTyp]}`;
    const form = document.querySelector(`#${formId}`);
    if (!form) {
        console.error(`[Gespräche] Formular nicht gefunden: ${formId}`);
        return;
    }

    // Capture values carefully and normalize
    const geplantAm = String(form.querySelector('.geplant-am')?.value || '').trim();
    const durchgefuehrtAm = String(form.querySelector('.durchgefuehrt-am')?.value || '').trim();
    const praxisanleiter = form.querySelector('.praxisanleiter')?.value || '';
    const erledigt = form.querySelector('.erledigt')?.checked || false;
    const notizen = form.querySelector('.notizen')?.value || '';

    // Update state object safely
    const key = typeMap[gespraechTyp];

    // Ensure the structure exists before assignment
    if (!student.gespraeche) student.gespraeche = {};
    if (!student.gespraeche[key]) student.gespraeche[key] = {};

    student.gespraeche[key] = {
        ...student.gespraeche[key],
        geplantAm,
        datum: durchgefuehrtAm,
        praxisanleiter,
        erledigt,
        notizen
    };

    try {
        await saveState(student);
        showSaveIndicator(form, true);
        renderCalendar();
    } catch (error) {
        console.error('[Gespräche] Fehler beim Speichern:', error);
        showSaveIndicator(form, false);
    }
}

// Visuelles Feedback für Speichern
function showSaveIndicator(element, success) {
    // Falls schon ein Indikator da ist, entfernen
    element.querySelector('.save-indicator')?.remove();

    const indicator = document.createElement('span');
    indicator.className = 'save-indicator';
    indicator.textContent = success ? ' ✓ Gespeichert' : ' ✗ Fehler';
    indicator.style.cssText = `
        color: ${success ? '#10b981' : '#ef4444'};
        font-size: 12px;
        font-weight: 600;
        margin-left: 10px;
        animation: fadeInOut 2s forwards;
    `;

    // Am besten neben dem Titel/Header einfügen
    const header = element.querySelector('.milestone-header') || element;
    header.appendChild(indicator);

    setTimeout(() => indicator.remove(), 2000);
}

// Event Listeners für alle Gespräche
function setupGespraecheListeners(azubiId) {
    console.log('[Gespräche] Setup Listeners für Azubi:', azubiId);

    ['einfuehrung', 'zwischen', 'abschluss'].forEach(typ => {
        const form = document.querySelector(`#gespraech-${typ}`);
        if (form) {
            // Remove old listeners by cloning (if needed, but simple add here)
            form.querySelectorAll('input, select, textarea').forEach(field => {
                // Remove existing to avoid double listeners
                const newField = field.cloneNode(true);
                field.parentNode.replaceChild(newField, field);

                newField.addEventListener('change', () => {
                    const displayMap = {
                        'einfuehrung': 'Einführung',
                        'zwischen': 'Zwischen',
                        'abschluss': 'Abschluss'
                    };
                    saveGespraech(azubiId, displayMap[typ]);
                });
            });
        }
    });
}

// Gespräche laden und anzeigen
function loadGespraeche(azubiId) {
    console.log('[Gespräche] Lade für Azubi:', azubiId);
    const student = state.students.find(s => s.id === azubiId);
    if (!student) return;

    // Standard-Struktur sicherstellen
    if (!student.gespraeche) {
        student.gespraeche = {
            einfuehrung: { datum: '', praxisanleiter: '', erledigt: false, notizen: '' },
            zwischen: { datum: '', praxisanleiter: '', erledigt: false, notizen: '', geplantAm: '' },
            abschluss: { datum: '', praxisanleiter: '', erledigt: false, notizen: '', geplantAm: '' }
        };
    }

    ['einfuehrung', 'zwischen', 'abschluss'].forEach(typ => {
        const form = document.querySelector(`#gespraech-${typ}`);
        if (!form) return;

        const data = student.gespraeche[typ] || {};

        // Formuar RESETTEN bevor data geladen wird (verhindert leak)
        const geplant = form.querySelector('.geplant-am');
        if (geplant) geplant.value = data.geplantAm || '';

        form.querySelector('.durchgefuehrt-am').value = data.datum || '';
        form.querySelector('.praxisanleiter').value = data.praxisanleiter || '';
        form.querySelector('.erledigt').checked = data.erledigt || false;
        form.querySelector('.notizen').value = data.notizen || '';
    });
}

/**
 * KALENDER - GESPRÄCHS-MARKIERUNGEN (E, Z, A)
 */
function renderGespraechsMarker(azubi, balkenElement, aktuellesDatum) {
    if (!azubi.gespraeche) return;

    const checkAndAdd = (buchstabe, key) => {
        const talk = azubi.gespraeche[key];
        if (!talk) return;

        const datum = String(talk.datum || talk.geplantAm || '').trim();
        const erledigt = talk.erledigt;
        const nurGeplant = !talk.datum && talk.geplantAm;

        // NUR hinzufügen, wenn das Datum EXAKT mit dem aktuellen Kalendertag übereinstimmt!
        if (datum && datum === String(aktuellesDatum).trim()) {
            const marker = createGespraechsMarker(buchstabe, datum, erledigt, nurGeplant);
            balkenElement.appendChild(marker);
        }
    };

    checkAndAdd('E', 'einfuehrung');
    checkAndAdd('Z', 'zwischen');
    checkAndAdd('A', 'abschluss');
}

function createGespraechsMarker(buchstabe, datum, erledigt, nurGeplant = false) {
    const marker = document.createElement('span');
    marker.className = 'gespraechs-marker';

    // Auf dem Tages-Balken zentrieren (da wir jetzt pro Tag rendern)
    marker.style.left = '50%';
    marker.style.transform = 'translate(-50%, -50%)';

    // Style basierend auf Status
    if (erledigt) {
        marker.classList.add('erledigt');
        marker.innerHTML = `${buchstabe}<span class="haekchen">✓</span>`;
    } else if (nurGeplant) {
        marker.classList.add('geplant');
        marker.innerHTML = buchstabe;
    } else {
        marker.classList.add('offen');
        marker.innerHTML = `${buchstabe}<span class="warnung">!</span>`;
    }

    // Tooltip
    const names = { 'E': 'Einführungsgespräch', 'Z': 'Zwischengespräch', 'A': 'Abschlussgespräch' };
    const dateFormatted = new Date(datum).toLocaleDateString('de-DE');
    marker.title = `${names[buchstabe]}\n${dateFormatted}\n${erledigt ? '✓ Erledigt' : nurGeplant ? 'Geplant' : '! Überfällig'}`;

    return marker;
}

const renderAssignments = () => {
    assignmentList.innerHTML = '';
    const student = state.students.find(s => s.id === state.selectedStudentId);
    if (!student) return;

    student.arbeitsauftraege.forEach((as, index) => {
        const div = document.createElement('div');
        div.className = 'assignment-item';
        div.innerHTML = `
            <div class="assignment-main">
                <label class="checkbox-container">
                    <input type="checkbox" ${as.erledigt ? 'checked' : ''} class="as-check" data-index="${index}">
                    <span class="checkmark"></span>
                    <span class="assignment-title">${as.aufgabe}</span>
                </label>
                <button class="delete-assign" data-index="${index}" style="background: none; border: none; cursor: pointer; color: #ef4444;">✕</button>
            </div>
            <div class="assignment-meta">
                <span>Zuweisung: ${formatDate(as.zugewiesenAm)}</span>
                <input type="text" placeholder="Bemerkung..." class="as-note" data-index="${index}" value="${as.notizen || ''}">
            </div>
        `;
        assignmentList.appendChild(div);
    });

    // Listeners for individual changes
    document.querySelectorAll('.as-check').forEach(chk => {
        chk.addEventListener('change', (e) => {
            const idx = parseInt(e.target.dataset.index);
            student.arbeitsauftraege[idx].erledigt = e.target.checked;
            updateProgressBar();
            saveToLocalStorage();
        });
    });

    document.querySelectorAll('.as-note').forEach(input => {
        input.addEventListener('change', (e) => {
            const idx = parseInt(e.target.dataset.index);
            student.arbeitsauftraege[idx].notizen = e.target.value;
            saveToLocalStorage();
        });
    });

    document.querySelectorAll('.delete-assign').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const idx = parseInt(e.target.dataset.index);
            student.arbeitsauftraege.splice(idx, 1);
            renderAssignments();
            updateProgressBar();
            saveToLocalStorage();
        });
    });
};

addAssignmentBtn.addEventListener('click', () => {
    if (!state.selectedStudentId) return;
    const val = assignmentDropdown.value;
    if (!val) {
        alert('Bitte eine Aufgabe auswählen!');
        return;
    }

    const student = state.students.find(s => s.id === state.selectedStudentId);
    student.arbeitsauftraege.push({
        aufgabe: val,
        erledigt: false,
        zugewiesenAm: new Date().toISOString().split('T')[0],
        notizen: ''
    });

    // Clear dropdown
    assignmentDropdown.value = '';
    renderAssignments();
    updateProgressBar();
    saveToLocalStorage();
    // Sync assignment to Sheets
    if (isOnline) {
        syncStudentToSheets(student);
    }
});

/**
 * Anleitungsnachweis Functions
 */
const openDocModal = () => {
    if (!state.selectedStudentId) return;
    const student = state.students.find(s => s.id === state.selectedStudentId);
    if (!student) return;

    docStudentName.value = `${student.vorname} ${student.nachname}`;
    docBereich.value = student.anleitungsnachweis.bereich || "MIN-148 Pulmologie u. Infektiologie";

    // Pre-fill month_jahr if empty
    if (!student.anleitungsnachweis.monat_jahr && student.einsatzStart && student.einsatzEnde) {
        const period = `${formatDate(student.einsatzStart)} - ${formatDate(student.einsatzEnde)}`;
        docMonatJahr.value = period;
    } else {
        docMonatJahr.value = student.anleitungsnachweis.monat_jahr || "";
    }

    docKursNr.value = student.anleitungsnachweis.kurs_nr || "";
    docBemerkung.value = student.anleitungsnachweis.bemerkung || "";

    renderDocTable();
    calculateDocStats();
    docModal.classList.remove('hidden');
};

const renderDocTable = () => {
    const student = state.students.find(s => s.id === state.selectedStudentId);
    docTableBody.innerHTML = '';

    // Sort by date
    student.anleitungsnachweis.eintraege.sort((a, b) => (a.datum > b.datum ? 1 : -1));

    // Ensure at least 15 rows for visual consistency if needed, but per-data is better.
    // User asked for "Mindestens 15 Zeilen standardmäßig anzeigen". 
    // We'll render existing data + empty rows if count < 15.
    const entries = student.anleitungsnachweis.eintraege;
    const count = Math.max(15, entries.length);

    for (let i = 0; i < count; i++) {
        const entry = entries[i] || { datum: '', anleitungszeit_minuten: '', praxisanleiter: '', anleitungssituation: '' };

        // Define "empty" for print
        const isEmpty = !entry.datum && (!entry.anleitungszeit_minuten || entry.anleitungszeit_minuten == 0) && !entry.praxisanleiter && !entry.anleitungssituation;

        const tr = document.createElement('tr');
        if (isEmpty) tr.className = 'zeile-leer';

        tr.innerHTML = `
            <td><input type="date" class="doc-row-date" value="${entry.datum}" data-index="${i}"></td>
            <td><input type="number" class="doc-row-min" value="${entry.anleitungszeit_minuten}" data-index="${i}" min="0"></td>
            <td>
                <select class="doc-row-mentor" data-index="${i}">
                    <option value="">Wählen...</option>
                    <option value="Katrin Schulze" ${entry.praxisanleiter === 'Katrin Schulze' ? 'selected' : ''}>Katrin Schulze</option>
                    <option value="Dominique Büttner" ${entry.praxisanleiter === 'Dominique Büttner' ? 'selected' : ''}>Dominique Büttner</option>
                    <option value="Armand Murataj" ${entry.praxisanleiter === 'Armand Murataj' ? 'selected' : ''}>Armand Murataj</option>
                    <option value="Claus Clemens" ${entry.praxisanleiter === 'Claus Clemens' ? 'selected' : ''}>Claus Clemens</option>
                    <option value="Gilles Willet" ${entry.praxisanleiter === 'Gilles Willet' ? 'selected' : ''}>Gilles Willet</option>
                    <option value="Almedina Pilav" ${entry.praxisanleiter === 'Almedina Pilav' ? 'selected' : ''}>Almedina Pilav</option>
                </select>
            </td>
            <td class="sig-cell">
                ${entry.signatur ?
                `<img src="${entry.signatur}" class="sig-preview" data-index="${i}">` :
                `<button class="btn-sign" data-index="${i}">Signieren</button>`
            }
            </td>
            <td>
                <div class="situation-cell">
                    <div class="situation-preview" data-index="${i}">${entry.anleitungssituation || '<i>Kein Text hinterlegt</i>'}</div>
                    <button class="btn-edit-situation" data-index="${i}" title="Bearbeiten">✎</button>
                    <textarea class="hidden-situation" style="display:none;" data-index="${i}">${entry.anleitungssituation}</textarea>
                </div>
            </td>
            <td class="no-print"><button class="btn-delete-row" data-index="${i}">✕</button></td>
        `;
        docTableBody.appendChild(tr);
    }

    // Auto-resize handler for textareas
    const autoResize = (el) => {
        el.style.height = 'auto';
        el.style.height = el.scrollHeight + 'px';
    };

    document.querySelectorAll('.autosize').forEach(textarea => {
        textarea.addEventListener('input', () => autoResize(textarea));
        // Initial resize
        setTimeout(() => autoResize(textarea), 0);
    });

    // Attach listeners for live calculation
    document.querySelectorAll('.doc-row-min').forEach(input => {
        input.addEventListener('input', calculateDocStats);
    });

    document.querySelectorAll('.btn-sign, .sig-preview').forEach(el => {
        el.addEventListener('click', (e) => {
            const idx = parseInt(e.target.dataset.index);
            openSignatureModal(idx);
        });
    });

    document.querySelectorAll('.btn-edit-situation, .situation-preview').forEach(el => {
        el.addEventListener('click', (e) => {
            const idx = parseInt(e.target.dataset.index);
            openSituationModal(idx);
        });
    });

    document.querySelectorAll('.btn-delete-row').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const idx = parseInt(e.target.dataset.index);
            if (student.anleitungsnachweis.eintraege[idx]) {
                student.anleitungsnachweis.eintraege.splice(idx, 1);
                renderDocTable();
                calculateDocStats();
            } else {
                // If it's an empty placeholder row, just re-render to "clear" it conceptually 
                // but actually they are generated on the fly.
                renderDocTable();
            }
        });
    });
};

const calculateDocStats = () => {
    if (!state.selectedStudentId) return;
    const student = state.students.find(s => s.id === state.selectedStudentId);

    // Sum minutes from DOM (to handle unsaved live changes)
    let totalMin = 0;
    document.querySelectorAll('.doc-row-min').forEach(input => {
        totalMin += parseInt(input.value) || 0;
    });

    const totalHrs = (totalMin / 60).toFixed(1);

    // Calculate weeks
    const start = new Date(student.einsatzStart);
    const end = new Date(student.einsatzEnde);
    const diffTime = Math.abs(end - start);
    const weeks = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24 * 7)));

    const sollHrs = (weeks * 5.7).toFixed(1);
    const sollMin = Math.round(weeks * 5.7 * 60);

    statTotalMin.textContent = totalMin;
    statTotalHrs.textContent = totalHrs;
    statWeeks.textContent = weeks;
    statSollHrs.textContent = sollHrs;
    statSollMin.textContent = sollMin;

    const progress = Math.min(100, Math.round((totalMin / sollMin) * 100));
    docProgressFill.style.width = `${progress}%`;

    docStatusMsg.className = 'doc-status-msg';
    if (totalMin >= sollMin) {
        docStatusMsg.textContent = '✓ Anforderung erfüllt';
        docStatusMsg.classList.add('status-valid');
    } else {
        const diffMin = sollMin - totalMin;
        docStatusMsg.textContent = `⚠️ Noch ${diffMin} Min. fehlen`;
        docStatusMsg.classList.add('status-warn');
    }
};

const saveDocData = async () => {
    if (!state.selectedStudentId) return;
    const student = state.students.find(s => s.id === state.selectedStudentId);

    student.anleitungsnachweis.bereich = docBereich.value;
    student.anleitungsnachweis.monat_jahr = docMonatJahr.value;
    student.anleitungsnachweis.kurs_nr = docKursNr.value;
    student.anleitungsnachweis.bemerkung = docBemerkung.value;

    // Collect entries
    const entries = [];
    const rows = docTableBody.querySelectorAll('tr');
    rows.forEach(tr => {
        const row = tr;
        const date = row.querySelector('.doc-row-date').value;
        const min = parseInt(row.querySelector('.doc-row-min').value);
        const mentor = row.querySelector('.doc-row-mentor').value;
        const situation = row.querySelector('.hidden-situation').value;
        const sigPreview = row.querySelector('.sig-preview');
        const sigData = sigPreview ? sigPreview.src : null;

        if (date || min || mentor || situation || sigData) {
            entries.push({
                datum: date,
                anleitungszeit_minuten: min || 0,
                praxisanleiter: mentor,
                anleitungssituation: situation,
                signatur: sigData
            });
        }
    });

    student.anleitungsnachweis.eintraege = entries;
    await saveState(student);
    alert('Anleitungsnachweis wurde gespeichert.' + (isOnline ? ' ✓ Google Sheets synchronisiert' : ''));
    renderDocTable(); // Refresh IDs/UI
};

/**
 * Event Listeners
 */
addStudentBtn.addEventListener('click', () => {
    studentModal.classList.remove('hidden');
});

cancelStudentBtn.addEventListener('click', () => {
    studentModal.classList.add('hidden');
});

saveStudentBtn.addEventListener('click', addStudent);
const saveAll = () => {
    saveToLocalStorage();
    alert('Daten wurden lokal gespeichert.');
};
saveAllBtn.addEventListener('click', saveAll);
exportPdfBtn.addEventListener('click', () => {
    alert('Bitte nutzen Sie "Anleitungsnachweis führen" für den PDF-Export des Formblatts oder "Beurteilungen drucken" für die Feedbacks. Diese Schaltfläche druckt die aktuelle Kalenderübersicht.');
    window.print();
});

prevMonthBtn.addEventListener('click', () => {
    state.currentDate.setDate(1); // Avoid overflow when changing months
    state.currentDate.setMonth(state.currentDate.getMonth() - 1);
    renderCalendar();
    saveToLocalStorage();
});

nextMonthBtn.addEventListener('click', () => {
    state.currentDate.setDate(1); // Avoid overflow when changing months
    state.currentDate.setMonth(state.currentDate.getMonth() + 1);
    renderCalendar();
    saveToLocalStorage();
});

// Anleitungsnachweis Listeners
openDocBtn.addEventListener('click', openDocModal);
closeDocBtn.addEventListener('click', () => docModal.classList.add('hidden'));
saveDocBtn.addEventListener('click', saveDocData);
printDocBtn.addEventListener('click', () => printAnleitungsnachweis());
addDocRowBtn.addEventListener('click', () => {
    const student = state.students.find(s => s.id === state.selectedStudentId);
    student.anleitungsnachweis.eintraege.push({
        datum: '',
        anleitungszeit_minuten: '',
        praxisanleiter: '',
        anleitungssituation: ''
    });
    renderDocTable();
});

// ========================================
// App Initialization — Google Sheets
// ========================================


// ========================================
// Migration Banner
// ========================================



// ========================================
// Initial Load
// ========================================

// Sofort aus localStorage laden (schnell)
try {
    loadFromLocalStorage();
    renderStudents();
    renderCalendar();

    if (state.selectedStudentId) {
        selectStudent(state.selectedStudentId);
    }
} catch (error) {
    console.error('[Startup] Critical local load failure:', error);
}

// Dann asynchron Google Sheets verbinden

/**
 * Print Anleitungsnachweis: Creates a temporary clean container that bypasses
 * the modal entirely, avoiding all CSS positioning issues.
 */
function printAnleitungsnachweis() {
    // 1. Collect data from the form
    const bereich = document.getElementById('doc-bereich')?.value || '';
    const studentName = document.getElementById('doc-student-name')?.value || '';
    const monatJahr = document.getElementById('doc-monat-jahr')?.value || '';
    const kursNr = document.getElementById('doc-kurs-nr')?.value || '';
    const bemerkung = document.getElementById('doc-bemerkung')?.value || '';

    // 2. Collect only filled table rows
    const rows = document.querySelectorAll('#doc-table-body tr');
    let tableRowsHTML = '';
    rows.forEach(row => {
        const datum = row.querySelector('input[type="date"]')?.value || '';
        const minuten = row.querySelector('input[type="number"]')?.value || '';
        const mentor = row.querySelector('select')?.value || '';
        const situation = row.querySelector('.hidden-situation')?.value || '';
        const sigImg = row.querySelector('.sig-preview')?.src;

        if (datum && minuten) {
            const formattedDate = new Date(datum).toLocaleDateString('de-DE');
            tableRowsHTML += `<tr>
                <td>${formattedDate}</td>
                <td>${minuten}</td>
                <td>${mentor}</td>
                <td style="text-align:center; padding:1px;">
                    ${sigImg ? `<img src="${sigImg}" style="max-height:35px; max-width:100%; display:block; margin:0 auto;">` : ''}
                </td>
                <td style="white-space:pre-wrap">${situation}</td>
            </tr>`;
        }
    });

    // 3. Open a NEW clean window - bypasses ALL CSS issues
    const baseUrl = window.location.href.substring(0, window.location.href.lastIndexOf('/') + 1);
    const headerImgUrl = baseUrl + 'charite-header.png';
    const printWindow = window.open('', '_blank', 'width=800,height=600');
    if (!printWindow) {
        alert('Pop-up blockiert! Bitte Pop-ups für diese Seite erlauben.');
        return;
    }

    printWindow.document.write(`<!DOCTYPE html>
<html lang="de">
<head>
    <meta charset="UTF-8">
    <title>Anleitungsnachweis</title>
    <style>
        @page {
            size: A4 portrait;
            margin: 0;
        }
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: Arial, sans-serif;
            font-size: 10pt;
            padding: 15mm;
            color: #000;
        }
        .header-img {
            max-width: 100%;
            height: auto;
            margin-bottom: 5mm;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin: 3mm 0;
        }
        td, th {
            border: 1px solid #000;
            padding: 2mm;
            font-size: 9pt;
            vertical-align: top;
        }
        th {
            background-color: #f0f0f0;
            font-weight: bold;
            text-align: left;
        }
        .info-text {
            margin: 3mm 0;
            font-size: 9pt;
            font-style: italic;
        }
        .bemerkung-label {
            font-weight: bold;
            margin-top: 5mm;
            margin-bottom: 2mm;
            font-size: 10pt;
        }
        .bemerkung-text {
            border: 1px solid #000;
            padding: 2mm;
            min-height: 15mm;
            font-size: 9pt;
            white-space: pre-wrap;
        }
        .unterschriften {
            display: flex;
            justify-content: space-between;
            margin-top: 10mm;
            font-size: 9pt;
        }
        .unterschriften > div {
            text-align: center;
            width: 45%;
        }
        .sig-line {
            border-bottom: 1px solid #000;
            margin-bottom: 3mm;
            height: 20mm;
        }
        .footer-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10mm;
            table-layout: fixed;
        }
        .footer-table td {
            border: 1px solid #999;
            padding: 1mm;
            font-size: 7.5pt;
            color: #555;
            height: 7mm;
            vertical-align: top;
        }
        .footer-label {
            display: block;
            font-weight: bold;
            font-size: 7pt;
            margin-bottom: 0.5mm;
        }
    </style>
</head>
<body>
    <img src="${headerImgUrl}" alt="Charité Logo" class="header-img">
    <table>
        <tr><td style="width:120px;font-weight:bold">Bereich</td><td colspan="3">${bereich}</td></tr>
        <tr><td style="font-weight:bold">Auszubildende/r</td><td colspan="3">${studentName}</td></tr>
        <tr><td style="font-weight:bold">Monat / Jahr</td><td>${monatJahr}</td><td style="font-weight:bold">Kurs-Nr.</td><td>${kursNr}</td></tr>
    </table>
    <div class="info-text">Verpflichtend sind 15% Anleitung pro Auszubildender und Einsatz (entspricht 5,7h/ Woche)</div>
    <table>
        <thead>
            <tr>
                <th style="width:12%">Tag / Datum</th>
                <th style="width:10%">Minuten</th>
                <th style="width:20%">Praxisanleitung</th>
                <th style="width:15%">Handzeichen</th>
                <th>Anleitungssituation / Gespräche</th>
            </tr>
        </thead>
        <tbody>${tableRowsHTML}</tbody>
    </table>
    <div class="bemerkung-label">Bemerkung:</div>
    <div class="bemerkung-text">${bemerkung || '&nbsp;'}</div>

    <table class="footer-table">
        <tr>
            <td style="width: 20%;"><span class="footer-label">Version:</span> 1</td>
            <td style="width: 25%;"><span class="footer-label">Überprüfung am:</span> 26.02.2026</td>
            <td style="width: 35%;"><span class="footer-label">Erstellt von:</span> Claus Clemens</td>
            <td rowspan="2" style="width: 20%; text-align: center; vertical-align: middle; border-left: 2px solid #000;">
                <span style="font-size: 10pt; font-weight: bold;">Seite</span><br>
                1 von 1
            </td>
        </tr>
        <tr>
            <td><span class="footer-label">Freigabe:</span></td>
            <td><span class="footer-label">Nächste Überprüfung:</span> 26.02.2028</td>
            <td><span class="footer-label">Pfl. / Freigegeben:</span></td>
        </tr>
    </table>
</body>
</html>`);

    printWindow.document.close();

    // Wait for content and image to load, then print
    printWindow.onload = () => {
        setTimeout(() => {
            printWindow.print();
            // Don't auto-close - let user close after printing
        }, 300);
    };

    // Fallback: if onload doesn't fire (some browsers with local files)
    setTimeout(() => {
        if (!printWindow.closed) {
            printWindow.print();
        }
    }, 1000);
}





/**
 * ASSESSMENT FUNCTIONS (Tagesbeurteilung)
 */
const renderAssessments = () => {
    assessmentList.innerHTML = '';
    const student = state.students.find(s => s.id === state.selectedStudentId);
    if (!student || !student.beurteilungen) return;

    student.beurteilungen.slice().reverse().forEach((be, index) => {
        const reverseIdx = student.beurteilungen.length - 1 - index;
        const div = document.createElement('div');
        div.className = 'milestone-card';
        div.style.marginBottom = '8px';
        div.style.padding = '12px';
        div.innerHTML = `
            <div style="display: flex; justify-content: space-between; font-size: 0.8rem; color: var(--text-muted); margin-bottom: 4px;">
                <span><strong>${be.assessor}</strong> (${be.shift})</span>
                <span>${formatDate(be.date)}</span>
            </div>
            <div style="font-size: 0.9rem; line-height: 1.4; white-space: pre-wrap;">${be.rating}</div>
            <div style="text-align: right; margin-top: 8px;">
                <button class="delete-eval btn-ghost" data-index="${reverseIdx}" style="padding: 2px 8px; color: #ef4444; font-size: 0.75rem;">Löschen</button>
            </div>
        `;
        assessmentList.appendChild(div);
    });

    const deleteBtns = assessmentList.querySelectorAll('.delete-eval');
    deleteBtns.forEach(btn => {
        btn.onclick = () => {
            const idx = parseInt(btn.dataset.index);
            if (confirm('Beurteilung wirklich löschen?')) {
                student.beurteilungen.splice(idx, 1);
                renderAssessments();
                saveToLocalStorage();
            }
        };
    });
};

if (addEvalBtn) {
    addEvalBtn.onclick = () => {
        const student = state.students.find(s => s.id === state.selectedStudentId);
        if (!student) return;

        const assessor = evalAssessor.value.trim();
        const date = evalDate.value;
        const shift = evalShift.value;
        const rating = evalRating.value.trim();

        if (!assessor || !date || !rating) {
            alert('Bitte alle Felder für die Beurteilung ausfüllen!');
            return;
        }

        if (!student.beurteilungen) student.beurteilungen = [];

        student.beurteilungen.push({
            assessor,
            date,
            shift,
            rating,
            createdAt: new Date().toISOString()
        });

        // Reset inputs
        evalRating.value = '';
        // assessor and date stay for easier multiple entries

        renderAssessments();
        saveToLocalStorage();
    };
}

if (printEvalsBtn) {
    printEvalsBtn.onclick = () => {
        const student = state.students.find(s => s.id === state.selectedStudentId);
        if (!student || !student.beurteilungen || student.beurteilungen.length === 0) {
            alert('Keine Beurteilungen zum Drucken vorhanden!');
            return;
        }

        const printWin = window.open('', '_blank');
        let html = `
            <html>
            <head>
                <title>Beurteilungen - ${student.vorname} ${student.nachname}</title>
                <style>
                    body { font-family: 'Inter', sans-serif; padding: 40px; color: #333; }
                    h1 { color: #3b82f6; border-bottom: 2px solid #3b82f6; padding-bottom: 10px; }
                    .student-info { margin-bottom: 30px; font-size: 1.1rem; }
                    .eval-card { border: 1px solid #ddd; padding: 15px; margin-bottom: 15px; page-break-inside: avoid; border-radius: 8px; }
                    .eval-header { display: flex; justify-content: space-between; border-bottom: 1px dashed #eee; margin-bottom: 10px; padding-bottom: 5px; font-weight: bold; }
                    .eval-content { white-space: pre-wrap; line-height: 1.5; }
                    @media print {
                        .no-print { display: none; }
                    }
                </style>
            </head>
            <body>
                <h1>Tagesbeurteilungen</h1>
                <div class="student-info">
                    <strong>Name:</strong> ${student.vorname} ${student.nachname} (${student.personType})<br>
                    <strong>Einsatz:</strong> ${formatDate(student.einsatzStart)} bis ${formatDate(student.einsatzEnde)}
                </div>
        `;

        student.beurteilungen.forEach(be => {
            html += `
                <div class="eval-card">
                    <div class="eval-header">
                        <span>${formatDate(be.date)} - ${be.shift}</span>
                        <span>Mitarbeiter:in: ${be.assessor}</span>
                    </div>
                    <div class="eval-content">${be.rating}</div>
                </div>
            `;
        });

        html += `
                <div class="no-print" style="margin-top: 30px; text-align: center;">
                    <button onclick="window.print()" style="padding: 10px 20px; background: #3b82f6; color: white; border: none; border-radius: 5px; cursor: pointer;">Drucken</button>
                </div>
            </body>
            </html>
        `;

        printWin.document.write(html);
        printWin.document.close();
    };
}

/**
 * SIGNATURE PAD LOGIC
 */
let sigContext = signaturePad ? signaturePad.getContext('2d') : null;
let isDrawing = false;
let currentSigIndex = null;

const setupSignaturePad = () => {
    if (!sigContext) return;

    sigContext.lineWidth = 2;
    sigContext.lineJoin = 'round';
    sigContext.lineCap = 'round';
    sigContext.strokeStyle = '#000';

    const getPos = (e) => {
        const rect = signaturePad.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
            x: clientX - rect.left,
            y: clientY - rect.top
        };
    };

    const startDrawing = (e) => {
        isDrawing = true;
        const pos = getPos(e);
        sigContext.beginPath();
        sigContext.moveTo(pos.x, pos.y);
        e.preventDefault();
    };

    const draw = (e) => {
        if (!isDrawing) return;
        const pos = getPos(e);
        sigContext.lineTo(pos.x, pos.y);
        sigContext.stroke();
        e.preventDefault();
    };

    const stopDrawing = () => {
        isDrawing = false;
    };

    signaturePad.addEventListener('mousedown', startDrawing);
    signaturePad.addEventListener('mousemove', draw);
    window.addEventListener('mouseup', stopDrawing);

    signaturePad.addEventListener('touchstart', startDrawing);
    signaturePad.addEventListener('touchmove', draw);
    signaturePad.addEventListener('touchend', stopDrawing);
};

const openSignatureModal = (index) => {
    currentSigIndex = index;
    signatureModal.classList.remove('hidden');
    if (sigContext) {
        sigContext.clearRect(0, 0, signaturePad.width, signaturePad.height);
    }
};

closeSigBtn.onclick = cancelSigBtn.onclick = () => {
    signatureModal.classList.add('hidden');
};

clearSigBtn.onclick = () => {
    if (sigContext) {
        sigContext.clearRect(0, 0, signaturePad.width, signaturePad.height);
    }
};

saveSigBtn.onclick = () => {
    const student = state.students.find(s => s.id === state.selectedStudentId);
    if (!student || currentSigIndex === null) return;

    const dataUrl = signaturePad.toDataURL();

    // Check if anything was drawn
    const blank = document.createElement('canvas');
    blank.width = signaturePad.width;
    blank.height = signaturePad.height;
    if (dataUrl === blank.toDataURL()) {
        alert('Bitte erst unterschreiben!');
        return;
    }

    if (!student.anleitungsnachweis.eintraege[currentSigIndex]) {
        student.anleitungsnachweis.eintraege[currentSigIndex] = {
            datum: '', anleitungszeit_minuten: 0, praxisanleiter: '', anleitungssituation: ''
        };
    }

    student.anleitungsnachweis.eintraege[currentSigIndex].signatur = dataUrl;
    signatureModal.classList.add('hidden');
    renderDocTable();
    saveToLocalStorage();
};

/**
 * SITUATION MODAL LOGIC
 */
let currentSituationIndex = null;

const openSituationModal = (index) => {
    currentSituationIndex = index;
    const student = state.students.find(s => s.id === state.selectedStudentId);
    const text = student.anleitungsnachweis.eintraege[index].anleitungssituation || '';

    situationTextFull.value = text;
    situationModal.classList.remove('hidden');
    situationTextFull.focus();
};

closeSituationBtn.onclick = cancelSituationBtn.onclick = () => {
    situationModal.classList.add('hidden');
};

saveSituationBtn.onclick = () => {
    const student = state.students.find(s => s.id === state.selectedStudentId);
    if (!student || currentSituationIndex === null) return;

    student.anleitungsnachweis.eintraege[currentSituationIndex].anleitungssituation = situationTextFull.value;

    situationModal.classList.add('hidden');
    renderDocTable();
    saveToLocalStorage();
};

setupSignaturePad();
