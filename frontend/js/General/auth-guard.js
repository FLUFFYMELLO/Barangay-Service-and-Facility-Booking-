async function requireAuth() {
  const {
    data: { session }
  } = await client.auth.getSession();

  if (!session) {
    window.location.href = "../General/login.html";
    return null;
  }

  return session;
}