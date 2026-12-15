
/* =========================================
   MANLY PLASTICS - PET COLLECTION SYSTEM
   Administrative Dashboard Logic
   ========================================= */
 
// SYSTEM CONFIGURATION

const OPERATOR_ID =
    "47a79f78-ab1b-4e6b-8bed-d1a867233690";

const TIMEZONE = "Asia/Manila";

const MONTHS = [
    "January", "February", "March",
    "April", "May", "June",
    "July", "August", "September",
    "October", "November", "December"
];

// HTML ELEMENTS

const loginSection = document.getElementById("login-section");
const loginForm = document.getElementById("login-form");
const loginButton = document.getElementById("login-button");
const loginStatus = document.getElementById("login-status");
const logoutButton = document.getElementById("logout-button");

const dashboardContent =
    document.getElementById("dashboard-content");

const dashboardStatus =
    document.getElementById("dashboard-status");

const yearFilter = document.getElementById("year-filter");
const monthFilter = document.getElementById("month-filter");

const refreshButton =
    document.getElementById("refresh-button");

const exportButton =
    document.getElementById("export-button");

// DASHBOARD STATE

let allRecords = [];
let filteredRecords = [];
let employeeDirectory = new Map();

let monthlyChart = null;
let distributionChart = null;

let authenticated = false;
let loading = false;

// FORMATTING FUNCTIONS

function formatNumber(value) {
    return Number(value).toLocaleString("en-PH");
}

function formatCurrency(value) {
    return "₱" + Number(value).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function getDateParts(value) {
    const parts = new Intl.DateTimeFormat("en-PH", {
        timeZone: TIMEZONE,
        year: "numeric",
        month: "numeric",
        day: "numeric"
    }).formatToParts(new Date(value));

    return {
        year: Number(
            parts.find(part => part.type === "year").value
        ),
        month: Number(
            parts.find(part => part.type === "month").value
        ),
        day: Number(
            parts.find(part => part.type === "day").value
        )
    };
}

function formatDate(value) {
    return new Date(value).toLocaleDateString("en-PH", {
        timeZone: TIMEZONE,
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

function formatTime(value) {
    return new Date(value).toLocaleTimeString("en-PH", {
        timeZone: TIMEZONE
    });
}

function getEmployeeName(employeeId) {
    if (employeeId === null) return "Guest";

    return employeeDirectory.get(employeeId) ||
        "Unknown Employee";
}

// AUTHENTICATION

async function verifyOperator(user) {
    if (!user || user.id !== OPERATOR_ID) {
        throw new Error("Unauthorized operator account.");
    }

    const { error } = await db
        .from("employees")
        .select("employee_id")
        .limit(1);

    if (error) throw error;
}

function setAuthenticated(value) {
    authenticated = value;

    loginSection.hidden = value;
    dashboardContent.hidden = !value;
    logoutButton.hidden = !value;

    if (!value) {
        allRecords = [];
        filteredRecords = [];
        employeeDirectory.clear();

        if (monthlyChart) {
            monthlyChart.destroy();
            monthlyChart = null;
        }

        if (distributionChart) {
            distributionChart.destroy();
            distributionChart = null;
        }

        [
            "employee-table",
            "monthly-table",
            "yearly-table",
            "records-table"
        ].forEach(id => {
            document.getElementById(id).replaceChildren();
        });

        [
            "total-bottles",
            "employee-bottles",
            "guest-bottles",
            "total-credits"
        ].forEach(id => {
            document.getElementById(id).textContent = "--";
        });

        document.getElementById("last-updated").textContent =
            "Last updated: --";

        dashboardStatus.textContent = "";
        exportButton.disabled = true;
    }
}

// LOGIN

loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    loginButton.disabled = true;
    loginStatus.textContent = "Authenticating...";

    try {
        const email =
            document.getElementById("email").value.trim();

        const password =
            document.getElementById("password").value;

        const user = await loginOperator(email, password);

        await verifyOperator(user);

        loginStatus.textContent = "";

        setAuthenticated(true);

        await loadDashboard();

    } catch (error) {
        try {
            await logoutOperator();
        } catch (_) {}

        setAuthenticated(false);

        loginStatus.textContent =
            "Login failed: " + error.message;

    } finally {
        document.getElementById("password").value = "";
        loginButton.disabled = false;
    }
});

// LOGOUT

logoutButton.addEventListener("click", async () => {
    if (loading) return;

    logoutButton.disabled = true;

    try {
        await logoutOperator();

        setAuthenticated(false);

        loginStatus.textContent =
            "Successfully logged out.";

    } catch (error) {
        dashboardStatus.textContent =
            "Logout failed: " + error.message;

    } finally {
        logoutButton.disabled = false;
    }
});

// RETRIEVE ALL EMPLOYEES

async function fetchEmployees() {
    const employees = [];

    const pageSize = 500;
    let offset = 0;

    while (true) {
        const { data, error } = await db
            .from("employees")
            .select("employee_id, employee_name")
            .order("employee_id")
            .range(offset, offset + pageSize - 1);

        if (error) throw error;

        employees.push(...data);

        if (data.length < pageSize) break;

        offset += pageSize;
    }

    employeeDirectory = new Map(
        employees.map(employee => [
            employee.employee_id,
            employee.employee_name
        ])
    );
}

// RETRIEVE ALL COLLECTION RECORDS

async function fetchCollectionRecords() {
    const records = [];

    const pageSize = 500;
    let offset = 0;

    while (true) {
        const { data, error } = await db
            .from("collection_records")
            .select(
                "date_time, employee_id, " +
                "bottles_collected, credits_earned"
            )
            .order("date_time", { ascending: false })
            .order("employee_id", { ascending: true })
            .range(offset, offset + pageSize - 1);

        if (error) throw error;

        records.push(...data);

        if (data.length < pageSize) break;

        offset += pageSize;
    }

    return records.map(record => {
        const date = getDateParts(record.date_time);

        return {
            ...record,
            bottles_collected:
                Number(record.bottles_collected),
            credits_earned:
                Number(record.credits_earned),
            year: date.year,
            month: date.month
        };
    });
}

// YEAR FILTER

function populateYearFilter() {
    const previousYear = yearFilter.value;

    const currentYear =
        getDateParts(new Date()).year;

    const years = [
        ...new Set([
            currentYear,
            ...allRecords.map(record => record.year)
        ])
    ].sort((a, b) => b - a);

    yearFilter.replaceChildren();

    years.forEach(year => {
        const option = document.createElement("option");

        option.value = year;
        option.textContent = year;

        yearFilter.appendChild(option);
    });

    yearFilter.value =
        years.includes(Number(previousYear))
            ? previousYear
            : String(currentYear);
}

// COLLECTION TOTALS

function calculateTotals(records) {
    let totalBottles = 0;
    let employeeBottles = 0;
    let guestBottles = 0;
    let totalCreditCents = 0;

    records.forEach(record => {
        const bottles = record.bottles_collected;

        totalBottles += bottles;

        totalCreditCents += Math.round(
            record.credits_earned * 100
        );

        if (record.employee_id === null) {
            guestBottles += bottles;
        } else {
            employeeBottles += bottles;
        }
    });

    return {
        totalBottles,
        employeeBottles,
        guestBottles,
        totalCredits: totalCreditCents / 100
    };
}

// SUMMARY CARDS

function renderSummaryCards() {
    const totals = calculateTotals(filteredRecords);

    document.getElementById("total-bottles").textContent =
        formatNumber(totals.totalBottles);

    document.getElementById("employee-bottles").textContent =
        formatNumber(totals.employeeBottles);

    document.getElementById("guest-bottles").textContent =
        formatNumber(totals.guestBottles);

    document.getElementById("total-credits").textContent =
        formatCurrency(totals.totalCredits);
}

// SAFE TABLE ROW CREATION

function addTableRow(tableBody, values, className = "") {
    const row = document.createElement("tr");

    if (className) row.className = className;

    values.forEach(value => {
        const cell = document.createElement("td");

        cell.textContent = value;

        row.appendChild(cell);
    });

    tableBody.appendChild(row);
}

function showEmptyTable(tableBody, columns, message) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = columns;
    cell.className = "empty-state";
    cell.textContent = message;

    row.appendChild(cell);
    tableBody.appendChild(row);
}

// EMPLOYEE COLLECTION SUMMARY

function renderEmployeeTable() {
    const tableBody =
        document.getElementById("employee-table");

    tableBody.replaceChildren();

    const employeeRecords = filteredRecords.filter(
        record => record.employee_id !== null
    );

    const grouped = new Map();

    employeeRecords.forEach(record => {
        if (!grouped.has(record.employee_id)) {
            grouped.set(record.employee_id, []);
        }

        grouped.get(record.employee_id).push(record);
    });

    const rows = Array.from(grouped.entries()).map(
        ([employeeId, records]) => ({
            employeeId,
            name: getEmployeeName(employeeId),
            ...calculateTotals(records)
        })
    );

    rows.sort((a, b) =>
        b.totalBottles - a.totalBottles ||
        a.employeeId.localeCompare(b.employeeId)
    );

    if (!rows.length) {
        showEmptyTable(
            tableBody,
            4,
            "No employee collection records for this period."
        );

        return;
    }

    rows.forEach(row => {
        addTableRow(tableBody, [
            row.employeeId,
            row.name,
            formatNumber(row.totalBottles),
            formatCurrency(row.totalCredits)
        ]);
    });

    const totals = calculateTotals(employeeRecords);

    addTableRow(tableBody, [
        "TOTAL",
        "",
        formatNumber(totals.totalBottles),
        formatCurrency(totals.totalCredits)
    ], "total-row");
}

// MONTHLY COLLECTION SUMMARY

function getMonthlySummary(year) {
    return MONTHS.map((monthName, index) => {
        const records = allRecords.filter(record =>
            record.year === year &&
            record.month === index + 1
        );

        return {
            month: monthName,
            ...calculateTotals(records)
        };
    });
}

function renderMonthlyTable() {
    const tableBody =
        document.getElementById("monthly-table");

    tableBody.replaceChildren();

    const year = Number(yearFilter.value);

    const monthlySummary = getMonthlySummary(year);

    monthlySummary.forEach(row => {
        addTableRow(tableBody, [
            row.month,
            formatNumber(row.employeeBottles),
            formatNumber(row.guestBottles),
            formatNumber(row.totalBottles),
            formatCurrency(row.totalCredits)
        ]);
    });

    const totals = calculateTotals(
        allRecords.filter(record => record.year === year)
    );

    addTableRow(tableBody, [
        "TOTAL " + year,
        formatNumber(totals.employeeBottles),
        formatNumber(totals.guestBottles),
        formatNumber(totals.totalBottles),
        formatCurrency(totals.totalCredits)
    ], "total-row");
}

// YEARLY COLLECTION SUMMARY

function renderYearlyTable() {
    const tableBody =
        document.getElementById("yearly-table");

    tableBody.replaceChildren();

    const years = [
        ...new Set([
            getDateParts(new Date()).year,
            ...allRecords.map(record => record.year)
        ])
    ].sort((a, b) => b - a);

    years.forEach(year => {
        const records = allRecords.filter(
            record => record.year === year
        );

        const totals = calculateTotals(records);

        addTableRow(tableBody, [
            year,
            formatNumber(totals.employeeBottles),
            formatNumber(totals.guestBottles),
            formatNumber(totals.totalBottles),
            formatCurrency(totals.totalCredits)
        ]);
    });

    const totals = calculateTotals(allRecords);

    addTableRow(tableBody, [
        "GRAND TOTAL",
        formatNumber(totals.employeeBottles),
        formatNumber(totals.guestBottles),
        formatNumber(totals.totalBottles),
        formatCurrency(totals.totalCredits)
    ], "total-row");
}

// DETAILED COLLECTION RECORDS

function renderRecordsTable() {
    const tableBody =
        document.getElementById("records-table");

    tableBody.replaceChildren();

    if (!filteredRecords.length) {
        showEmptyTable(
            tableBody,
            6,
            "No collection records for the selected period."
        );

        return;
    }

    filteredRecords.forEach(record => {
        addTableRow(tableBody, [
            formatDate(record.date_time),
            formatTime(record.date_time),
            record.employee_id || "Guest",
            getEmployeeName(record.employee_id),
            formatNumber(record.bottles_collected),
            formatCurrency(record.credits_earned)
        ]);
    });
}

// MONTHLY COLLECTION CHART

function renderMonthlyChart() {
    if (monthlyChart) monthlyChart.destroy();

    const year = Number(yearFilter.value);

    const summary = getMonthlySummary(year);

    monthlyChart = new Chart(
        document.getElementById("monthly-chart"),
        {
            type: "bar",

            data: {
                labels: MONTHS.map(month =>
                    month.substring(0, 3)
                ),

                datasets: [
                    {
                        label: "Employee Deposits",
                        data: summary.map(
                            row => row.employeeBottles
                        ),
                        backgroundColor: "#e30613",
                        borderRadius: 4
                    },
                    {
                        label: "Guest Deposits",
                        data: summary.map(
                            row => row.guestBottles
                        ),
                        backgroundColor: "#9ca3af",
                        borderRadius: 4
                    }
                ]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                plugins: {
                    legend: {
                        position: "bottom"
                    }
                },

                scales: {
                    x: {
                        stacked: true
                    },
                    y: {
                        stacked: true,
                        beginAtZero: true,
                        ticks: {
                            precision: 0
                        },
                        title: {
                            display: true,
                            text: "Bottles Collected"
                        }
                    }
                }
            }
        }
    );
}

// COLLECTION DISTRIBUTION CHART


function renderDistributionChart() {
    if (distributionChart) distributionChart.destroy();

    const totals = calculateTotals(filteredRecords);

    const total = totals.totalBottles;

    const employeePercent = total > 0
        ? (totals.employeeBottles / total * 100).toFixed(2)
        : "0.00";

    const guestPercent = total > 0
        ? (totals.guestBottles / total * 100).toFixed(2)
        : "0.00";

    distributionChart = new Chart(
        document.getElementById("distribution-chart"),
        {
            type: "doughnut",

            data: {
                labels: [
                    "Employee Deposits (" + employeePercent + "%)",
                    "Guest Deposits (" + guestPercent + "%)"
                ],

                datasets: [{
                    data: [
                        totals.employeeBottles,
                        totals.guestBottles
                    ],
                    backgroundColor: [
                        "#e30613",
                        "#9ca3af"
                    ],
                    borderWidth: 2,
                    borderColor: "#ffffff"
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "65%",

                plugins: {
                    legend: {
                        position: "bottom"
                    },

                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                return context.label +
                                    ": " + context.raw +
                                    " bottle(s)";
                            }
                        }
                    }
                }
            },

            plugins: [{
                id: "distributionLabels",

                afterDatasetsDraw(chart) {
                    const { ctx, chartArea } = chart;

                    ctx.save();

                    const percentages = [
                        employeePercent,
                        guestPercent
                    ];

                    chart.getDatasetMeta(0).data.forEach(
                        (arc, index) => {
                            if (Number(percentages[index]) < 5) return;

                            const position = arc.tooltipPosition();

                            ctx.font = "bold 13px Arial";
                            ctx.fillStyle = "#ffffff";
                            ctx.textAlign = "center";
                            ctx.textBaseline = "middle";

                            ctx.fillText(
                                percentages[index] + "%",
                                position.x,
                                position.y
                            );
                        }
                    );

                    const x = (chartArea.left + chartArea.right) / 2;
                    const y = (chartArea.top + chartArea.bottom) / 2;

                    ctx.textAlign = "center";
                    ctx.textBaseline = "middle";

                    ctx.font = "bold 30px Arial";
                    ctx.fillStyle = "#252525";
                    ctx.fillText(formatNumber(total), x, y - 10);

                    ctx.font = "12px Arial";
                    ctx.fillStyle = "#6b7280";
                    ctx.fillText("Total Bottles", x, y + 15);

                    ctx.restore();
                }
            }]
        }
    );
}

// APPLY YEAR AND MONTH FILTERS

function applyFilters() {
    if (!authenticated) return;

    const selectedYear = Number(yearFilter.value);
    const selectedMonth = monthFilter.value;

    filteredRecords = allRecords.filter(record => {
        const yearMatches =
            record.year === selectedYear;

        const monthMatches =
            selectedMonth === "all" ||
            record.month === Number(selectedMonth);

        return yearMatches && monthMatches;
    });

    renderSummaryCards();
    renderEmployeeTable();
    renderMonthlyTable();
    renderYearlyTable();
    renderRecordsTable();

    if (typeof Chart !== "undefined") {
        renderMonthlyChart();
        renderDistributionChart();
    }

    const period = selectedMonth === "all"
        ? String(selectedYear)
        : MONTHS[Number(selectedMonth) - 1] +
            " " + selectedYear;

    dashboardStatus.textContent =
        "Selected period: " + period +
        " | " + formatNumber(filteredRecords.length) +
        " collection record(s)." +
        " Monthly summary covers the selected year." +
        " Yearly summary covers all available years.";

    if (typeof Chart === "undefined") {
        dashboardStatus.textContent +=
            " Charts unavailable: Chart.js did not load.";
    }
}

// LOAD DASHBOARD DATA

async function loadDashboard() {
    if (!authenticated || loading) return;

    loading = true;

    refreshButton.disabled = true;
    exportButton.disabled = true;
    logoutButton.disabled = true;
    yearFilter.disabled = true;
    monthFilter.disabled = true;

    dashboardStatus.textContent =
        "Retrieving collection records from Supabase...";

    let loadedSuccessfully = false;

    try {
        await fetchEmployees();

        allRecords = await fetchCollectionRecords();

        populateYearFilter();

        applyFilters();

        document.getElementById("last-updated").textContent =
            "Last updated: " +
            formatDate(new Date()) + " " +
            formatTime(new Date()) + " (PHT)";

        loadedSuccessfully = true;

    } catch (error) {
        console.error("Dashboard error:", error);

        dashboardStatus.textContent =
            "Unable to refresh dashboard: " +
            error.message +
            ". Any previously displayed data may be outdated.";

    } finally {
        loading = false;

        refreshButton.disabled = false;
        exportButton.disabled = !loadedSuccessfully;
        logoutButton.disabled = false;
        yearFilter.disabled = !loadedSuccessfully;
        monthFilter.disabled = !loadedSuccessfully;
    }
}

// CSV EXPORT

function escapeCSV(value) {
    let text = String(value ?? "");

    // Prevent spreadsheet formula injection.
    if (/^[\s]*[=+\-@]/.test(text) ||
        /^[\t\r\n]/.test(text)) {
        text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
}

function exportCSV() {
    if (!authenticated || loading ||
        exportButton.disabled) return;

    const headers = [
        "Date",
        "Time (PHT)",
        "Employee ID",
        "Employee Name",
        "Bottles Collected",
        "Credits Earned (PHP)"
    ];

    const rows = filteredRecords.map(record => [
        formatDate(record.date_time),
        formatTime(record.date_time),
        record.employee_id === null
            ? "Guest"
            : "'" + record.employee_id,
        getEmployeeName(record.employee_id),
        record.bottles_collected,
        record.credits_earned.toFixed(2)
    ]);

    const csv = [headers, ...rows]
        .map(row => row.map(escapeCSV).join(","))
        .join("\r\n");

    const blob = new Blob(
        ["\uFEFF" + csv],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    const month = monthFilter.value === "all"
        ? "All-Months"
        : MONTHS[Number(monthFilter.value) - 1];

    link.href = url;

    link.download =
        "Manly-PET-Collection-" +
        yearFilter.value + "-" +
        month + ".csv";

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// DASHBOARD EVENT LISTENERS

yearFilter.addEventListener("change", applyFilters);

monthFilter.addEventListener("change", applyFilters);

refreshButton.addEventListener("click", loadDashboard);

exportButton.addEventListener("click", exportCSV);

// SESSION RESTORATION

async function initializeDashboard() {
    setAuthenticated(false);

    loginButton.disabled = true;

    try {
        const session = await getOperatorSession();

        if (session) {
            await verifyOperator(session.user);

            setAuthenticated(true);

            await loadDashboard();
        }

    } catch (error) {
        setAuthenticated(false);

        loginStatus.textContent =
            "Session verification failed: " + error.message;

    } finally {
        loginButton.disabled = false;
    }
}

// START DASHBOARD

initializeDashboard();
