
/* =========================================
   MANLY PLASTICS - PET COLLECTION SYSTEM
   Machine Logic and Database Integration
   ========================================= */

// SYSTEM CONFIGURATION

const SCREEN_DELAY = 1500;
const SUMMARY_DURATION = 10000;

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

const loginForm = document.getElementById("operator-login-form");
const loginEmail = document.getElementById("operator-email");
const loginPassword = document.getElementById("operator-password");
const loginButton = document.getElementById("operator-login");
const logoutButton = document.getElementById("operator-logout");
const operatorStatus = document.getElementById("operator-status");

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
let operatorAuthenticated = false;
let busy = false;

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

// CONTROL AVAILABILITY

function updateButtons() {
    Object.values(buttons).forEach(button => {
        button.disabled = true;
    });

    employeeInput.disabled = true;
    logoutButton.disabled = busy ||
        currentScreen === "depositing";

    if (!operatorAuthenticated || busy) return;

    employeeInput.disabled = currentScreen !== "start";

    buttons.reset.disabled =
        currentScreen === "depositing";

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

// OPERATOR AUTHENTICATION


function setOperatorState(authenticated) {
    operatorAuthenticated = authenticated;

    document.getElementById("operator-panel").hidden = authenticated;

    loginForm.hidden = authenticated;
    logoutButton.hidden = !authenticated;

    if (authenticated) {
        operatorStatus.textContent =
            "Operator authenticated. Database connected.";

        startMachine();
    } else {
        operatorStatus.textContent =
            "Operator not authenticated.";

        currentEmployee = null;
        guestMode = false;
        employeeInput.value = "";

        showScreen(
            "welcome",
            "Please log in to activate the machine."
        );
    }
}

async function verifyOperator(user) {
    if (!user || user.id !==
        "47a79f78-ab1b-4e6b-8bed-d1a867233690") {
        throw new Error("Unauthorized operator account.");
    }

    const { error } = await db
        .from("employees")
        .select("employee_id")
        .limit(1);

    if (error) throw error;
}

loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    loginButton.disabled = true;
    operatorStatus.textContent = "Authenticating...";

    try {
        const user = await loginOperator(
            loginEmail.value.trim(),
            loginPassword.value
        );

        await verifyOperator(user);

        loginPassword.value = "";

        setOperatorState(true);

    } catch (error) {
        try {
            await logoutOperator();
        } catch (_) {}

        setOperatorState(false);

        operatorStatus.textContent =
            "Login failed: " + error.message;
    } finally {
        loginPassword.value = "";
        loginButton.disabled = false;
    }
});

logoutButton.addEventListener("click", async () => {
    if (busy || currentScreen === "depositing") return;

    busy = true;
    updateButtons();

    try {
        await logoutOperator();

        setOperatorState(false);

    } catch (error) {
        operatorStatus.textContent =
            "Logout failed: " + error.message;
    } finally {
        busy = false;
        updateButtons();
    }
});

// INITIALIZE MACHINE

function startMachine() {
    if (!operatorAuthenticated || busy) return;

    currentEmployee = null;
    guestMode = false;
    employeeInput.value = "";

    showScreen("welcome", "Machine initializing...");

    nextScreen(() => {
        showScreen(
            "start",
            "Ready for employee ID or Guest Mode."
        );
    });
}

// EMPLOYEE ID RECOGNITION

async function scanEmployee() {
    if (!operatorAuthenticated ||
        busy ||
        currentScreen !== "start") return;

    const id = employeeInput.value.trim();

    if (!id) {
        status.textContent = "Please enter an employee ID.";
        return;
    }

    busy = true;
    updateButtons();

    status.textContent = "Verifying employee ID...";

    try {
        const employee = await findEmployee(id);

        if (!employee) {
            status.textContent =
                "Employee ID not recognized. Please try again.";
            return;
        }

        currentEmployee = {
            id: employee.employee_id,
            name: employee.employee_name
        };

        guestMode = false;

        showScreen("identified", "Employee ID recognized.");

        showInformation([
            "ID Number: " + currentEmployee.id,
            "Name: " + currentEmployee.name
        ]);

        nextScreen(openInsertionCover, 2500);

    } catch (error) {
        status.textContent =
            "Employee verification failed: " + error.message;
    } finally {
        busy = false;
        updateButtons();
    }
}

// GUEST MODE

function startGuestMode() {
    if (!operatorAuthenticated ||
        busy ||
        currentScreen !== "start") return;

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
    if (!operatorAuthenticated ||
        busy ||
        currentScreen !== "insert") return;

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
                showScreen(
                    "retry",
                    "Remove bottle to try again."
                );
            }, 2500);
        }
    });
}

// SAVE SUCCESSFUL DEPOSIT TO SUPABASE

async function depositBottle() {
    if (!operatorAuthenticated ||
        busy ||
        currentScreen !== "recognized") return;

    busy = true;

    const employeeId =
        guestMode ? null : currentEmployee.id;

    const employeeName =
        guestMode ? "Guest" : currentEmployee.name;

    showScreen("depositing", "Recording bottle deposit...");

    try {
        await new Promise(resolve =>
            setTimeout(resolve, 2000)
        );

        const record = await saveBottleDeposit(employeeId);

        showScreen(
            "collected",
            "Bottle collection saved to database."
        );

        let totals = null;

        try {
            totals = await getEmployeeTotals(employeeId);
        } catch (error) {
            console.error("Unable to retrieve totals:", error);
        }

        nextScreen(() => {
            showTransactionSummary(
                record,
                employeeName,
                totals
            );
        }, 2000);

    } catch (error) {
        console.error("Deposit recording failed:", error);

        showScreen(
            "error" in screens ? "error" : "cancelled",
            "Unable to confirm database save. " +
            "Check collection records before retrying. " +
            error.message
        );
    } finally {
        busy = false;
        updateButtons();
    }
}

// TRANSACTION SUMMARY

function showTransactionSummary(record, employeeName, totals) {
    showScreen(
        "success",
        "Transaction successfully recorded."
    );

    const date = new Date(record.date_time);

    const dateText = date.toLocaleDateString("en-PH", {
        timeZone: "Asia/Manila"
    });

    const timeText = date.toLocaleTimeString("en-PH", {
        timeZone: "Asia/Manila"
    });

    const lines = [
        "Date: " + dateText,
        "Time: " + timeText,
        "ID Number: " + (record.employee_id || "Guest"),
        "Name: " + employeeName,
        "Acquired Credits: ₱" +
            Number(record.credits_earned).toFixed(2)
    ];

    if (record.employee_id !== null) {
        lines.push(
            "Total Bottles Recycled: " +
            (totals ? totals.totalBottles : "Unavailable")
        );

        lines.push(
            "Total Credits: " +
            (totals
                ? "₱" + totals.totalCredits.toFixed(2)
                : "Unavailable")
        );
    } else {
        lines.push(
            "Total Bottles Recycled: " +
            record.bottles_collected
        );

        lines.push("Total Credits: ₱0.00");
    }

    showInformation(lines);

    nextScreen(startMachine, SUMMARY_DURATION);
}

// CANCEL TRANSACTION

function cancelTransaction() {
    if (buttons.cancel.disabled || busy) return;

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
    if (currentScreen === "retry" && !busy) {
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

// RESTORE EXISTING OPERATOR SESSION

async function initializeSystem() {
    setOperatorState(false);

    try {
        const session = await getOperatorSession();

        if (session) {
            await verifyOperator(session.user);
            setOperatorState(true);
        }

    } catch (error) {
        operatorStatus.textContent =
            "Session verification failed: " + error.message;
    }
}

// START SYSTEM

initializeSystem();
