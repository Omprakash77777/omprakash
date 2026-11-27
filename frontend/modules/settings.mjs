export function createSettingsManager({
  request,
  endpoint,
  getUser,
  setUser,
  setSession,
  setTheme,
  renderFocusTimer,
  showToast,
  isValidEmail,
  $
}) {
  function getPreferences() {
    const user = getUser();
    return {
      theme: user?.preferences?.theme || "dark",
      focusDuration: user?.preferences?.focusDuration || 25,
      breakDuration: user?.preferences?.breakDuration || 5
    };
  }

  function renderPreferenceFields() {
    const preferences = getPreferences();
    $("settingsFocusDuration").value = preferences.focusDuration;
    $("settingsBreakDuration").value = preferences.breakDuration;
  }

  function render() {
    const user = getUser();
    if (!user) return;
    $("settingsName").value = user.name || "";
    $("settingsEmail").value = user.email || "";
    renderPreferenceFields();
  }

  async function saveUserPreferences(updates) {
    const data = await request(`${endpoint}/preferences`, {
      method: "PATCH",
      body: JSON.stringify(updates)
    });
    setUser({
      ...getUser(),
      preferences: data.preferences
    });
    if (updates.theme) setTheme(updates.theme, false);
    renderPreferenceFields();
    renderFocusTimer();
    return data.preferences;
  }

  async function saveProfile(event) {
    event.preventDefault();
    const name = $("settingsName").value.trim();
    const email = $("settingsEmail").value.trim();
    const button = $("saveProfile");

    if (!name || name.length > 80) {
      showToast("Name must be between 1 and 80 characters.", "error");
      $("settingsName").focus();
      return;
    }
    if (!isValidEmail(email) || email.length > 254) {
      showToast("Enter a valid email address.", "error");
      $("settingsEmail").focus();
      return;
    }

    button.disabled = true;
    button.textContent = "Saving…";
    try {
      const data = await request(`${endpoint}/profile`, {
        method: "PATCH",
        body: JSON.stringify({ name, email })
      });
      setSession(data.token, data.user);
      render();
      showToast(data.message || "Profile updated.", "success");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "Save profile";
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    const currentPassword = $("currentPassword").value;
    const newPassword = $("newPassword").value;
    const confirmPassword = $("confirmNewPassword").value;
    const button = $("changePassword");

    if (!currentPassword) {
      showToast("Enter your current password.", "error");
      $("currentPassword").focus();
      return;
    }
    if (newPassword.length < 8) {
      showToast("New password must contain at least 8 characters.", "error");
      $("newPassword").focus();
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("The new passwords do not match.", "error");
      $("confirmNewPassword").focus();
      return;
    }

    button.disabled = true;
    button.textContent = "Changing…";
    try {
      const data = await request(`${endpoint}/password`, {
        method: "PUT",
        body: JSON.stringify({ currentPassword, newPassword })
      });
      $("passwordSettingsForm").reset();
      showToast(data.message || "Password changed successfully.", "success");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "Change password";
    }
  }

  async function savePreferences(event) {
    event.preventDefault();
    const focusDuration = Number($("settingsFocusDuration").value);
    const breakDuration = Number($("settingsBreakDuration").value);
    const button = $("savePreferences");

    if (!Number.isInteger(focusDuration) || focusDuration < 1 || focusDuration > 180) {
      showToast("Focus duration must be from 1 to 180 minutes.", "error");
      $("settingsFocusDuration").focus();
      return;
    }
    if (!Number.isInteger(breakDuration) || breakDuration < 1 || breakDuration > 60) {
      showToast("Break duration must be from 1 to 60 minutes.", "error");
      $("settingsBreakDuration").focus();
      return;
    }

    button.disabled = true;
    button.textContent = "Saving…";
    try {
      await saveUserPreferences({ focusDuration, breakDuration });
      showToast("Preferences saved.", "success");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "Save preferences";
    }
  }

  return {
    getPreferences,
    render,
    saveUserPreferences,
    saveProfile,
    changePassword,
    savePreferences
  };
}
