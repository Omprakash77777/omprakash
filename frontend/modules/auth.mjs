import { isValidEmail } from "./utils.mjs";

export function createAuthController({
  authRequest,
  endpoint,
  getToken,
  setSession,
  loadTasks,
  showToast,
  showAuthError,
  clearAuthError,
  closeAuth,
  requestConfirmation,
  clearTasks,
  renderAll,
  documentRef = document
}) {
  async function submitLogin(event) {
    event.preventDefault();
    const email = documentRef.getElementById("loginEmail").value.trim();
    const password = documentRef.getElementById("loginPassword").value;

    if (!isValidEmail(email)) {
      showAuthError("Please enter a valid email address.");
      documentRef.getElementById("loginEmail").focus();
      return;
    }
    if (!password) {
      showAuthError("Please enter your password.");
      documentRef.getElementById("loginPassword").focus();
      return;
    }

    clearAuthError();
    try {
      const data = await authRequest(`${endpoint}/login`, {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      setSession(data.token, data.user);
      closeAuth(false);
      await loadTasks();
      showToast("Login successful.", "success");
    } catch (error) {
      showAuthError(error.message);
    }
  }

  async function submitRegister(event) {
    event.preventDefault();
    const name = documentRef.getElementById("registerName").value.trim();
    const email = documentRef.getElementById("registerEmail").value.trim();
    const password = documentRef.getElementById("registerPassword").value;

    if (!name) {
      showAuthError("Please enter your name.");
      documentRef.getElementById("registerName").focus();
      return;
    }
    if (!isValidEmail(email)) {
      showAuthError("Please enter a valid email address.");
      documentRef.getElementById("registerEmail").focus();
      return;
    }
    if (password.length < 8) {
      showAuthError("Password must contain at least 8 characters.");
      documentRef.getElementById("registerPassword").focus();
      return;
    }

    clearAuthError();
    try {
      const data = await authRequest(`${endpoint}/register`, {
        method: "POST",
        body: JSON.stringify({ name, email, password })
      });
      setSession(data.token, data.user);
      closeAuth(false);
      await loadTasks();
      showToast("Account created successfully.", "success");
    } catch (error) {
      showAuthError(error.message);
    }
  }

  async function logout() {
    const confirmed = await requestConfirmation(
      "Log out of TaskFlow?",
      "You will return to the landing page. Your saved tasks will remain in your account.",
      "Log out"
    );
    if (!confirmed) return;

    setSession("", null);
    clearTasks();
    renderAll();
    closeAuth(false);
    showToast("Logged out successfully.", "success");
  }

  async function checkSession() {
    const token = getToken();
    if (!token) {
      setSession("", null);
      return false;
    }

    try {
      const data = await authRequest(`${endpoint}/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setSession(token, data.user);
      return true;
    } catch (error) {
      if ([401, 403, 404].includes(error.status)) {
        setSession("", null);
      } else {
        showToast(`Unable to verify your session. Check your connection and try again: ${error.message}`, "error");
      }
      return false;
    }
  }

  return { submitLogin, submitRegister, logout, checkSession };
}
