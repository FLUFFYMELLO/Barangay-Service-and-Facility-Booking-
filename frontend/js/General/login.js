// Redirect based on selected role
document.getElementById("loginForm").addEventListener("submit", function (e) {
  e.preventDefault();
  const selectedRole = document.querySelector('input[name="role"]:checked');
  const role = selectedRole ? selectedRole.value : "resident";

  if (role === "admin") {
    window.location.href = "../Admin-side/Dashboard.html";
  } else {
    window.location.href = "../User-side/Main-Menu.html";
  }
});