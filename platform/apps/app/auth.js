import { notify } from "/packages/ui/notify.js";
import "/packages/ui/iconography.js";
import { apiRequest, ApiError } from "/packages/contracts/api-client.js";
import { setupResponsibleRegistration } from "/apps/app/responsible-registration.js";

const APP_ICONS = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10.5V20h14v-9.5M9 20v-6h6v6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  publish: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  chat: '<path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  swap: '<path d="m7 7-4 4 4 4M3 11h14M17 3l4 4-4 4M21 7H7"/>',
  gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8H7.5a2.5 2.5 0 1 1 2.2-3.7L12 8Zm0 0h4.5a2.5 2.5 0 1 0-2.2-3.7L12 8Z"/>',
  cart: '<circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/><path d="M3 4h2l2.4 10.4A2 2 0 0 0 9.3 16h7.9a2 2 0 0 0 1.9-1.4L21 8H6"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  payment: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>',
  delivery: '<path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>',
};

function icon(name) {
  return `<svg class="fc-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${APP_ICONS[name] ?? APP_ICONS.home}</svg>`;
}

function setupAppIconography() {
  const root = document.querySelector('main[data-surface="app"]');
  if (root?.dataset.iconified === "true") return;
  const routeIcon = href => {
    if (href.includes("/search")) return "search";
    if (href.includes("/publish")) return "publish";
    if (href.includes("/chat") || href.includes("/negotiation")) return "chat";
    if (href.includes("/profile") || href.includes("/courier")) return "user";
    if (href.includes("/payment") || href.includes("/wallet")) return "payment";
    if (href.includes("/delivery")) return "delivery";
    return "home";
  };

  document.querySelectorAll(".phone-nav a, .app-menu a").forEach(link => {
    const marker = link.querySelector("span");
    if (marker) marker.innerHTML = icon(routeIcon(link.getAttribute("href") ?? ""));
    if (link.classList.contains("active")) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  const actionIcons = { Trocar: "swap", Doar: "gift", Comprar: "cart", Favoritos: "heart" };
  document.querySelectorAll(".quick-action").forEach(action => {
    const label = action.textContent.trim();
    const marker = action.querySelector("span");
    if (marker && actionIcons[label]) marker.innerHTML = icon(actionIcons[label]);
  });

  const notification = document.querySelector(".notification-button");
  if (notification) {
    const badge = notification.querySelector("span");
    notification.innerHTML = icon("bell");
    if (badge) notification.append(badge);
  }

  document.querySelectorAll("button, a").forEach(control => {
    if (["♡", "♥"].includes(control.textContent.trim())) {
      control.innerHTML = icon("heart");
      if (!control.getAttribute("aria-label")) control.setAttribute("aria-label", "Favoritar");
    }
  });
}

function setupSyntheticDataDisclosure() {
  const contextPanel = document.querySelector(".context-panel");
  if (!contextPanel || contextPanel.querySelector("[data-synthetic-disclosure]")) return;
  const disclosure = document.createElement("div");
  disclosure.className = "notice";
  disclosure.dataset.syntheticDisclosure = "true";
  disclosure.setAttribute("role", "note");
  disclosure.textContent = "Dados sintéticos · demonstração local";
  contextPanel.append(disclosure);
}

function setupAuthValidation() {
  const busyForms = new WeakSet();
  const contactValid = value => value.includes('@') ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) : /^\d{8,15}$/.test(value.replace(/\D/g, ''));
  const validPassword = value => value.length >= 12 && value.length <= 1024 && value.trim().length >= 12;
  const checkedChallenge = result => {
    if (!/^[A-Za-z0-9_-]{43}$/.test(result?.challenge ?? '')) throw new ApiError('invalid_auth_response', 'Não foi possível obter o código. Tente novamente.', 502);
    return result.challenge;
  };
  const showError = (form, message) => {
    const error = form.querySelector(".field-error");
    if (error) error.textContent = message;
    form.querySelectorAll(".input").forEach(input => input.classList.toggle("invalid", !input.checkValidity()));
  };
  const submitState = (form, label) => {
    busyForms.add(form);
    const button = form.querySelector('[type="submit"]');
    const original = button.textContent;
    button.disabled = true;
    button.innerHTML = `<span class="inline-spinner"></span> ${label}`;
    const resend = form.id === 'verify-form' ? document.getElementById('resend-code') : null;
    if (resend) resend.disabled = true;
    return () => { busyForms.delete(form); button.disabled = false; button.textContent = original; if (resend) resend.disabled = false; };
  };
  const fail = (form, error) => {
    showError(form, error instanceof ApiError ? error.message : "Não foi possível concluir. Tente novamente.");
  };
  const contactPayload = value => value.includes("@") ? { email: value } : { phone: value };

  const login = document.getElementById("login-form");
  if (login) login.addEventListener("submit", async event => {
    event.preventDefault();
    if (busyForms.has(login)) return;
    const inputs = login.querySelectorAll("input");
    const contact = inputs[0].value.trim();
    if (!contactValid(contact)) return showError(login, "Informe um e-mail ou telefone válido.");
    if (inputs[1].value.length < 6) return showError(login, "A senha precisa ter pelo menos 6 caracteres.");
    const restore = submitState(login, "Entrando...");
    showError(login, "");
    try {
      const body = { ...contactPayload(contact), password: inputs[1].value };
      inputs[1].value = '';
      const result = await apiRequest("/v1/auth/login", { method: "POST", body });
      if (result.mfaRequired === true || ['admin','moderator'].includes(result.user?.role)) {
        location.pathname = '/admin/login'; return;
      }
      if (!result.user?.id) throw new ApiError('invalid_auth_response', 'Não foi possível confirmar o acesso. Tente novamente.', 502);
      location.pathname = "/app/home";
    } catch (error) { fail(login, error); restore(); }
  });

  const register = document.getElementById("register-form");
  if (register) {
    register.querySelector('input[type="password"]')?.closest('.form-group')?.insertAdjacentHTML('beforebegin','<div class="form-group"><label for="register-invitation">Código de convite do piloto (se recebido)</label><input id="register-invitation" name="pilotInvitationToken" class="input" minlength="43" maxlength="43" autocomplete="one-time-code" placeholder="Cole o código de 43 caracteres"></div>');
    register.querySelector('.terms')?.insertAdjacentHTML('beforebegin','<label class="terms" data-adult-declaration><input type="checkbox" required> Confirmo que tenho 18 anos ou mais.</label>');
    register.addEventListener("submit", async event => {
    event.preventDefault();
    if (busyForms.has(register)) return;
    const inputs = register.querySelectorAll("input");
    const contact = inputs[1].value.trim();
    if (inputs[0].value.trim().length < 3) return showError(register, "Informe seu nome completo.");
    if (!contactValid(contact)) return showError(register, "Informe um e-mail ou telefone válido.");
    const invitationToken = inputs[2].value.trim();
    if (invitationToken && !/^[A-Za-z0-9_-]{43}$/.test(invitationToken)) return showError(register, "O código de convite deve ter 43 caracteres válidos.");
    if (!validPassword(inputs[3].value)) return showError(register, "A senha precisa ter entre 12 e 1024 caracteres e não pode conter apenas espaços.");
    if (inputs[3].value !== inputs[4].value) return showError(register, "As senhas precisam ser iguais.");
    if (!inputs[5].checked) return showError(register, "Confirme que você tem 18 anos ou mais.");
    if (!inputs[6].checked) return showError(register, "Aceite os Termos de Uso e a Política de Privacidade.");
    const restore = submitState(register, "Criando conta...");
    showError(register, "");
    try {
      const password = inputs[3].value;
      inputs[3].value = ''; inputs[4].value = '';
      const result = await apiRequest("/v1/auth/register", {
        method: "POST",
        body: { displayName: inputs[0].value.trim(), ...contactPayload(contact), password, adultConfirmed: true, adultDeclarationVersion: "FC-AGE-1", ...(invitationToken ? { pilotInvitationToken: invitationToken } : {}) },
      });
      sessionStorage.setItem('fc.auth.verificationChallenge', checkedChallenge(result));
      sessionStorage.setItem("fc.auth.contact", contact);
      sessionStorage.setItem("fc.auth.mode", "verification");
      location.pathname = "/app/verify";
    } catch (error) { fail(register, error); restore(); }
    });
  }

  const recovery = document.getElementById("recovery-form");
  if (recovery) recovery.addEventListener("submit", async event => {
    event.preventDefault();
    if (busyForms.has(recovery)) return;
    const input = recovery.querySelector("input");
    const contact = input.value.trim();
    if (!contactValid(contact)) return showError(recovery, "Informe um e-mail ou telefone válido.");
    const restore = submitState(recovery, "Enviando código...");
    showError(recovery, "");
    try {
      const result = await apiRequest("/v1/auth/password/request", { method: "POST", body: contactPayload(contact) });
      sessionStorage.setItem("fc.auth.recoveryChallenge", checkedChallenge(result));
      sessionStorage.removeItem("fc.auth.recoveryToken");
      sessionStorage.setItem("fc.auth.contact", contact);
      sessionStorage.setItem("fc.auth.mode", "recovery");
      location.pathname = "/app/verify";
    } catch (error) { fail(recovery, error); restore(); }
  });

  const verify = document.getElementById("verify-form");
  if (verify) {
    const digits = [...verify.querySelectorAll(".otp input")];
    const contact = sessionStorage.getItem("fc.auth.contact");
    const target = verify.querySelector("[data-verification-target]");
    if (target && contact) target.textContent = contact;
    digits.forEach((input, index) => {
      input.value = "";
      input.addEventListener("input", () => {
        input.value = input.value.replace(/\D/g, "").slice(0, 1);
        if (input.value && digits[index + 1]) digits[index + 1].focus();
      });
      input.addEventListener("paste", event => {
        const pasted = event.clipboardData?.getData("text/plain").trim() ?? "";
        if (!/^[0-9]{6}$/.test(pasted) || digits.length !== 6) return;
        event.preventDefault();
        digits.forEach((field, position) => { field.value = pasted[position]; });
        digits[5].focus();
      });
      input.addEventListener("keydown", event => {
        if (event.key === "Backspace" && !input.value && digits[index - 1]) digits[index - 1].focus();
      });
    });
    verify.addEventListener("submit", async event => {
      event.preventDefault();
      if (busyForms.has(verify)) return;
      const token = digits.map(input => input.value).join("");
      if (token.length !== 6) return showError(verify, "Digite os seis números do código.");
      const restore = submitState(verify, "Verificando...");
      showError(verify, '');
      try {
        if (sessionStorage.getItem("fc.auth.mode") === "recovery") {
          if (!/^[A-Za-z0-9_-]{43}$/.test(sessionStorage.getItem("fc.auth.recoveryChallenge") ?? "")) {
            showError(verify, "Solicite um novo código de recuperação."); restore(); return;
          }
          sessionStorage.setItem("fc.auth.recoveryToken", token);
          location.pathname = "/app/reset-password";
        } else {
          const challenge = sessionStorage.getItem('fc.auth.verificationChallenge');
          if (!/^[A-Za-z0-9_-]{43}$/.test(challenge ?? '')) { showError(verify, 'Solicite um novo código de verificação.'); restore(); return; }
          const result = await apiRequest("/v1/auth/verification/confirm", { method: "POST", body: { token, challenge } });
          if (!result.user?.id || result.user.emailVerified !== true) throw new ApiError('invalid_auth_response', 'Não foi possível confirmar a conta. Tente novamente.', 502);
          sessionStorage.removeItem('fc.auth.verificationChallenge');
          location.pathname = "/app/login";
        }
      } catch (error) {
        if (error.code === 'too_many_attempts') {
          sessionStorage.removeItem('fc.auth.verificationChallenge');
          digits.forEach(input => { input.value = ''; });
        }
        fail(verify, error); restore();
      }
    });
    document.getElementById("resend-code")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      if (button.disabled || busyForms.has(verify)) return;
      busyForms.add(verify);
      const submit = verify.querySelector('[type="submit"]');
      const wasDisabled = submit.disabled;
      submit.disabled = true;
      button.disabled = true;
      const mode = sessionStorage.getItem("fc.auth.mode");
      const path = mode === "recovery" ? "/v1/auth/password/request" : "/v1/auth/verification/request";
      try {
        const result = await apiRequest(path, { method: "POST", body: contactPayload(contact ?? "") });
        if (mode === "recovery") {
          sessionStorage.setItem("fc.auth.recoveryChallenge", checkedChallenge(result));
          sessionStorage.removeItem("fc.auth.recoveryToken");
        } else {
          sessionStorage.setItem('fc.auth.verificationChallenge', checkedChallenge(result));
        }
        digits.forEach(input => { input.value = ""; });
        digits[0].focus();
        verify.querySelector(".otp-time").textContent = "Se houver uma conta ativa, o código será enviado. Use o código mais recente.";
        notify("Solicitação de novo código recebida", 2400);
      } catch (error) { fail(verify, error); }
      finally { busyForms.delete(verify); button.disabled = false; submit.disabled = wasDisabled; }
    });
  }

  const reset = document.getElementById("reset-password-form");
  if (reset) reset.addEventListener("submit", async event => {
    event.preventDefault();
    if (busyForms.has(reset)) return;
    const [password, confirmation] = reset.querySelectorAll("input");
    if (!validPassword(password.value)) return showError(reset, "A senha precisa ter entre 12 e 1024 caracteres e não pode conter apenas espaços.");
    if (password.value !== confirmation.value) return showError(reset, "As senhas precisam ser iguais.");
    const token = sessionStorage.getItem("fc.auth.recoveryToken");
    const challenge = sessionStorage.getItem("fc.auth.recoveryChallenge");
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(challenge ?? "")) return showError(reset, "Solicite um novo código de recuperação.");
    const restore = submitState(reset, "Salvando...");
    showError(reset, '');
    try {
      const nextPassword = password.value;
      password.value = ''; confirmation.value = '';
      const result = await apiRequest("/v1/auth/password/reset", { method: "POST", body: { token, challenge, password: nextPassword } });
      if (result.success !== true) throw new ApiError('invalid_auth_response', 'Não foi possível confirmar a alteração da senha. Tente novamente.', 502);
      sessionStorage.removeItem("fc.auth.recoveryToken");
      sessionStorage.removeItem("fc.auth.recoveryChallenge");
      notify("Senha atualizada com sucesso", 2400);
      location.pathname = "/app/login";
    } catch (error) {
      if (error.code === 'too_many_attempts') {
        sessionStorage.removeItem('fc.auth.recoveryToken'); sessionStorage.removeItem('fc.auth.recoveryChallenge');
      } else if (error.code === 'invalid_or_expired_token') {
        sessionStorage.removeItem('fc.auth.recoveryToken');
      }
      fail(reset, error); restore();
    }
  });

  document.getElementById("auth-retry")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.innerHTML = '<span class="inline-spinner"></span> Verificando conexão...';
    try {
      await apiRequest("/health");
      notify("Conexão restabelecida", 2400);
      location.pathname = "/app/login";
    } catch {
      notify("Conexão ainda indisponível", 2400);
      button.disabled = false;
      button.textContent = "Tentar novamente";
    }
  });
}

setupAuthValidation();
setupAppIconography();
setupSyntheticDataDisclosure();
void setupResponsibleRegistration({ apiRequest, ApiError, notify });

