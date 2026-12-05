

const SUPABASE_URL =
  "https://dfjxxxlsbiadfecuihkp.supabase.co";

const SUPABASE_KEY =
  "sb_publishable_SESD11pG9VTeZNtf9jKevw_MdjUpG9K";

const { createClient } = supabase;

const client = createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

console.log(
  document.getElementById("loginForm")
);

document.getElementById("loginForm")
  .addEventListener("submit", async function (e) {

    e.preventDefault();

    const email =
      document.getElementById("email").value;

    const password =
      document.getElementById("password").value;

    const { data, error } =
      await client.auth.signInWithPassword({
        email,
        password
      });

    console.log("LOGIN DATA:", data);
    console.log("LOGIN ERROR:", error);

    if (error) {
      alert(error.message);
      return;
    }

    const userId = data.user.id;

    const { data: profile, error: profileError } =
      await client
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();

    console.log("PROFILE:", profile);
    console.log("PROFILE ERROR:", profileError);

    const selectedRole =
      document.querySelector(
        'input[name="role"]:checked'
      ).value;

    console.log("SELECTED ROLE:", selectedRole);

    if (profile.account_status !== "approved") {
      alert("Your account is still pending approval.");
      return;
    }

    if (profile.role !== selectedRole) {
      alert("Incorrect login portal selected.");
      return;
    }

    if (profile.role === "admin") {
      window.location.href =
        "../Admin-side/Dashboard.html";
    }

    if (profile.role === "resident") {
      window.location.href =
        "../User-side/Main-Menu.html";
    }

  });
