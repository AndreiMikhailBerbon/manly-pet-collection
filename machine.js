
/* =========================================
   MANLY PLASTICS - PET COLLECTION SYSTEM
   Machine Logic and Hardware Simulation
   ========================================= */

// SYSTEM CONFIGURATION

const CREDIT_PER_BOTTLE = 0.10;
const SCREEN_DELAY = 1500;
const SUMMARY_DURATION = 10000;

// SAMPLE EMPLOYEE DATABASE
// Temporary records for prototype testing.
// Supabase will replace these later.

const employees = {
    "0027854": "Bobby Bobbito",
    "0027855": "Sample Employee A",
    "0027856": "Sample Employee B"
};

// ORIGINAL FIGMA SCREENS

const screens = {
    welcome: "Welcome Screen.png",
    start: "Tap Employee ID.png",
    identified: "ID Recognized.png",
    guest: "Guest Mode.png",
    insert: "Insertion Cover Open.png",
    scanning: "Scanning bottle.png",
    recognized: "PET bottle recognized.png",
    depositing: "Depositing bottle.png",
    collected: "Successfully collected.png",
    success: "Transaction successful.png",
    rejected: "Bottle not recognized.png",
    retry: "Remove bottle.png",
    cancelled: "Transaction cancelled.png"
};

// HTML ELEMENTS

const screen = document.getElementById("machine-screen");
const information = document.getElementById("screen-information");
const status = document.getElementById("machine-status");
const employeeInput = document.getElementById("employee-id");

const buttons = {
    scan: document.getElementById("scan-id"),
    guest: document.getElementById("guest-mode"),
    pet: document.getElementById("insert-pet"),
    invalid: document.getElementById("insert-invalid"),
    deposit: document.getElementById("physical-button"),
    remove: document.getElementById("remove-bottle"),
    cancel: document.getElementById("cancel"),
    reset: document.getElementById("reset")
};

// MACHINE STATE

let currentScreen = "welcome";
let currentEmployee = null;
let guestMode = false;
let screenTimer = null;
let collectionRecords = [];

// PRELOAD FIGMA IMAGES

Object.values(screens).forEach(filename => {
    const image = new Image();
    image.src = "petb/" + filename;
});

// DISPLAY FUNCTIONS

function showScreen(name, message = "") {
    clearTimeout(screenTimer);

    currentScreen = name;
    screen.src = "petb/" + screens[name];
    screen.alt = name + " machine screen";

    information.replaceChildren();
    status.textContent = message;

    updateButtons();
}

function showInformation(lines) {
    information.replaceChildren();

    lines.forEach(line => {
        const paragraph = document.createElement("p");
        paragraph.textContent = line;
        information.appendChild(paragraph);
    });
}

function nextScreen(callback, delay = SCREEN_DELAY) {
    clearTimeout(screenTimer);
    screenTimer = setTimeout(callback, delay);
}

// ENABLE ONLY APPROPRIATE CONTROLS

function updateButtons() {
    Object.values(buttons).forEach(button => {
        button.disabled = true;
    });

    employeeInput.disabled = currentScreen !== "start";

    buttons.reset.disabled = currentScreen === "depositing";

    if (currentScreen === "start") {
        buttons.scan.disabled = false;
        buttons.guest.disabled = false;
    }

    if (currentScreen === "insert") {
        buttons.pet.disabled = false;
        buttons.invalid.disabled = false;
        buttons.cancel.disabled = false;
    }

    if (currentScreen === "recognized") {
        buttons.deposit.disabled = false;
        buttons.cancel.disabled = false;
    }

    if (currentScreen === "retry") {
        buttons.remove.disabled = false;
        buttons.cancel.disabled = false;
    }
}

// INITIALIZE MACHINE

function startMachine() {
    currentEmployee = null;
    guestMode = false;
    employeeInput.value = "";

    showScreen("welcome", "Machine initializing...");

    nextScreen(() => {
        showScreen("start", "Ready for employee ID or Guest Mode.");
    });
}

// EMPLOYEE ID RECOGNITION

function scanEmployee() {
    if (currentScreen !== "start") return;

    const id = employeeInput.value.trim();

    if (!Object.hasOwn(employees, id)) {
        status.textContent =
            "Employee ID not recognized. Please try again.";
        return;
    }

    currentEmployee = {
        id: id,
        name: employees[id]
    };

    guestMode = false;

    showScreen("identified", "Employee ID recognized.");

    showInformation([
        "ID Number: " + currentEmployee.id,
        "Name: " + currentEmployee.name
    ]);

    nextScreen(openInsertionCover, 2500);
}

// GUEST MODE

function startGuestMode() {
    if (currentScreen !== "start") return;

    currentEmployee = null;
    guestMode = true;

    showScreen("guest", "Guest Mode activated.");

    nextScreen(openInsertionCover);
}

// BOTTLE INSERTION

function openInsertionCover() {
    showScreen("insert", "Waiting for bottle insertion.");
}

// SIMULATED BOTTLE RECOGNITION

function scanBottle(isValid) {
    if (currentScreen !== "insert") return;

    showScreen("scanning", "Scanning inserted bottle...");

    nextScreen(() => {
        if (isValid) {
            showScreen(
                "recognized",
                "PET bottle recognized. Press the physical button."
            );
        } else {
            showScreen("rejected", "Bottle rejected.");

            nextScreen(() => {
                showScreen("retry", "Remove bottle to try again.");
            }, 2500);
        }
    });
}

// COLLECTION RECORD
// Temporary storage until Supabase integration.

function saveCollection() {
    const record = {
        date_time: new Date().toISOString(),
        employee_id: guestMode ? null : currentEmployee.id,
        employee_name: guestMode ? "Guest" : currentEmployee.name,
        bottles_collected: 1,
        credits_earned: guestMode ? 0 : CREDIT_PER_BOTTLE
    };

    collectionRecords.push(record);

    return record;
}

// BOTTLE DEPOSIT

function depositBottle() {
    if (currentScreen !== "recognized") return;

    showScreen("depositing", "Depositing bottle...");

    nextScreen(() => {
        const record = saveCollection();

        showScreen("collected", "Bottle successfully collected.");

        nextScreen(() => {
            showTransactionSummary(record);
        }, 2000);
    }, 2000);
}

// TRANSACTION SUMMARY

function showTransactionSummary(record) {
    showScreen("success", "Transaction successfully completed.");

    const employeeRecords = collectionRecords.filter(item =>
        item.employee_id === record.employee_id
    );

    const totalBottles = employeeRecords.reduce(
        (total, item) => total + item.bottles_collected, 0
    );

    const totalCredits = employeeRecords.reduce(
        (total, item) => total + item.credits_earned, 0
    );

    const date = new Date(record.date_time);

    showInformation([
        "Date: " + date.toLocaleDateString("en-PH"),
        "Time: " + date.toLocaleTimeString("en-PH"),
        "ID Number: " + (record.employee_id || "Guest"),
        "Name: " + record.employee_name,
        "Acquired Credits: ₱" + record.credits_earned.toFixed(2),
        "Total Bottles Recycled: " + totalBottles,
        "Total Credits: ₱" + totalCredits.toFixed(2)
    ]);

    nextScreen(startMachine, SUMMARY_DURATION);
}

// CANCEL TRANSACTION

function cancelTransaction() {
    if (buttons.cancel.disabled) return;

    showScreen("cancelled", "Transaction cancelled.");

    nextScreen(startMachine, 2500);
}

// HARDWARE SIMULATION EVENT LISTENERS

buttons.scan.addEventListener("click", scanEmployee);

buttons.guest.addEventListener("click", startGuestMode);

buttons.pet.addEventListener("click", () => {
    scanBottle(true);
});

buttons.invalid.addEventListener("click", () => {
    scanBottle(false);
});

buttons.deposit.addEventListener("click", depositBottle);

buttons.remove.addEventListener("click", () => {
    if (currentScreen === "retry") {
        openInsertionCover();
    }
});

buttons.cancel.addEventListener("click", cancelTransaction);

buttons.reset.addEventListener("click", startMachine);

employeeInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        scanEmployee();
    }
});

// START SYSTEM

startMachine();
