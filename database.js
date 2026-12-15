
/* =========================================
   MANLY PLASTICS - PET COLLECTION SYSTEM
   Supabase Database Connection
   ========================================= */

const SUPABASE_URL =
    "https://vsfcmdastqdweeiemjjg.supabase.co".replace(/\s/g, "");

const SUPABASE_KEY =
    "sb_publishable_Iayf_BwAJvv7eixBPEzTww_rdUkk9ST";

// Initialize Supabase client

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// OPERATOR AUTHENTICATION

async function loginOperator(email, password) {
    const { data, error } =
        await db.auth.signInWithPassword({
            email,
            password
        });

    if (error) throw error;

    return data.user;
}

async function logoutOperator() {
    const { error } = await db.auth.signOut();

    if (error) throw error;
}

async function getOperatorSession() {
    const { data, error } =
        await db.auth.getSession();

    if (error) throw error;

    return data.session;
}

// EMPLOYEE IDENTIFICATION

async function findEmployee(employeeId) {
    const { data, error } = await db
        .from("employees")
        .select("employee_id, employee_name")
        .eq("employee_id", employeeId)
        .maybeSingle();

    if (error) throw error;

    return data;
}

// SAVE SUCCESSFUL BOTTLE DEPOSIT

async function saveBottleDeposit(employeeId) {
    const { data, error } = await db
        .from("collection_records")
        .insert({
            employee_id: employeeId || null
        })
        .select()
        .single();

    if (error) throw error;

    return data;
}

// RETRIEVE EMPLOYEE COLLECTION TOTALS

async function getEmployeeTotals(employeeId) {
    let query = db
        .from("collection_records")
        .select("bottles_collected, credits_earned");

    if (employeeId === null) {
        query = query.is("employee_id", null);
    } else {
        query = query.eq("employee_id", employeeId);
    }

    let totalBottles = 0;
    let totalCredits = 0;
    let offset = 0;
    const pageSize = 500;

    while (true) {
        const { data, error } = await query
            .order("date_time")
            .range(offset, offset + pageSize - 1);

        if (error) throw error;

        data.forEach(record => {
            totalBottles += Number(
                record.bottles_collected
            );

            totalCredits += Number(
                record.credits_earned
            );
        });

        if (data.length < pageSize) break;

        offset += pageSize;
    }

    return {
        totalBottles,
        totalCredits: Number(totalCredits.toFixed(2))
    };
}
