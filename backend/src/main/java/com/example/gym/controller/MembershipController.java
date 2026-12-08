package com.example.gym.controller;

import java.time.Duration;
import java.util.List;

import org.springframework.security.core.Authentication;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;

import com.example.gym.dto.AssignMembershipRequest;
import com.example.gym.dto.CreateMembershipQrLinkRequest;
import com.example.gym.dto.CreateMembershipPlanRequest;
import com.example.gym.dto.MembershipAssignmentResponse;
import com.example.gym.dto.MembershipPlanResponse;
import com.example.gym.dto.MembershipQrLinkResponse;
import com.example.gym.dto.MembershipValidationResponse;
import com.example.gym.dto.RenewMembershipRequest;
import com.example.gym.dto.UpdateClientMembershipRequest;
import com.example.gym.dto.ValidateMembershipTokenRequest;
import com.example.gym.dto.UpdateMembershipPlanRequest;
import com.example.gym.security.UserPrincipal;
import com.example.gym.service.MembershipQrDownloadService;
import com.example.gym.service.MembershipService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api")
public class MembershipController {

    private final MembershipService membershipService;
    private final MembershipQrDownloadService membershipQrDownloadService;

    public MembershipController(
            MembershipService membershipService,
            MembershipQrDownloadService membershipQrDownloadService) {
        this.membershipService = membershipService;
        this.membershipQrDownloadService = membershipQrDownloadService;
    }

    @GetMapping("/membership-plans")
    public List<MembershipPlanResponse> listPlans() {
        return membershipService.findAllPlans();
    }

    @PostMapping("/membership-plans")
    @ResponseStatus(HttpStatus.CREATED)
    public MembershipPlanResponse createPlan(@Valid @RequestBody CreateMembershipPlanRequest request) {
        return membershipService.createPlan(request);
    }

    @PutMapping("/membership-plans/{id}")
    public MembershipPlanResponse updatePlan(
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateMembershipPlanRequest request) {
        return membershipService.updatePlan(id, request);
    }

    @DeleteMapping("/membership-plans/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deletePlan(
            @PathVariable("id") Long id) {
        membershipService.deletePlan(id);
    }

    @PostMapping("/memberships")
    @ResponseStatus(HttpStatus.CREATED)
    public MembershipAssignmentResponse assignMembership(@Valid @RequestBody AssignMembershipRequest request, Authentication authentication) {
        return membershipService.assignMembership(request, authenticatedUser(authentication));
    }

    @PostMapping("/memberships/renew")
    @ResponseStatus(HttpStatus.CREATED)
    public MembershipAssignmentResponse renewMembership(
            @Valid @RequestBody RenewMembershipRequest request,
            Authentication authentication) {
        return membershipService.renewMembership(request, authenticatedUser(authentication));
    }

    @PutMapping("/memberships/{id}")
    public MembershipAssignmentResponse updateClientMembership(
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateClientMembershipRequest request) {
        return membershipService.updateClientMembership(id, request);
    }

    @PostMapping("/memberships/validate")
    public MembershipValidationResponse validateToken(
            @Valid @RequestBody ValidateMembershipTokenRequest request,
            Authentication authentication) {
        return membershipService.validateMembershipToken(request.token(), authenticatedUser(authentication));
    }

    @PostMapping("/memberships/{membershipId}/qr-download-links")
    @ResponseStatus(HttpStatus.CREATED)
    public MembershipQrLinkResponse createQrDownloadLink(
            @PathVariable("membershipId") Long membershipId,
            @Valid @RequestBody CreateMembershipQrLinkRequest request) {
        return membershipQrDownloadService.createDownloadLink(membershipId, request);
    }

    @GetMapping(value = "/membership-qr/{downloadToken}", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> showQrPage(@PathVariable("downloadToken") String downloadToken) {
        MembershipQrDownloadService.QrDownload download = membershipQrDownloadService.getDownload(downloadToken);
        return ResponseEntity.ok()
                .contentType(MediaType.TEXT_HTML)
                .body(buildQrPage(downloadToken, download.filename(), download.clientName()));
    }

    @GetMapping(value = "/membership-qr/{downloadToken}/image", produces = MediaType.IMAGE_PNG_VALUE)
    public ResponseEntity<byte[]> showQrImage(@PathVariable("downloadToken") String downloadToken) {
        MembershipQrDownloadService.QrDownload download = membershipQrDownloadService.getDownload(downloadToken);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(15)).cachePrivate())
                .contentType(MediaType.IMAGE_PNG)
                .body(download.imageBytes());
    }

    @GetMapping(value = "/membership-qr/{downloadToken}/download", produces = MediaType.IMAGE_PNG_VALUE)
    public ResponseEntity<byte[]> downloadQr(@PathVariable("downloadToken") String downloadToken) {
        MembershipQrDownloadService.QrDownload download = membershipQrDownloadService.getDownload(downloadToken);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + download.filename() + "\"")
                .contentType(MediaType.IMAGE_PNG)
                .body(download.imageBytes());
    }

    @GetMapping(value = "/membership-qr/{downloadToken}/rules", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> showRulesPage(@PathVariable("downloadToken") String downloadToken) {
        MembershipQrDownloadService.QrDownload download = membershipQrDownloadService.getDownload(downloadToken);
        return ResponseEntity.ok()
                .contentType(MediaType.TEXT_HTML)
                .body(buildRulesPage(downloadToken));
    }

    private String buildQrPage(String downloadToken, String filename, String clientName) {
        String safeToken = HtmlUtils.htmlEscape(downloadToken);
        String safeClientName = HtmlUtils.htmlEscape(clientName);
        String imageUrl = "/api/membership-qr/" + safeToken + "/image";
        String rulesUrl = "/api/membership-qr/" + safeToken + "/rules";

        return """
                <!doctype html>
                <html lang="es">
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1">
                  <title>QR de acceso - M Club Gym</title>
                  <link rel="preload" as="image" href="{{IMAGE_URL}}">
                  <style>
                    :root {
                      color-scheme: light dark;
                      --bg: #f2f2f7;
                      --fg: #1c1c1e;
                      --muted: #6e6e73;
                      --primary: #8944ab;
                      --primary-fg: #ffffff;
                      --glass: rgba(255, 255, 255, 0.62);
                      --glass-border: rgba(255, 255, 255, 0.75);
                      --chip: rgba(0, 0, 0, 0.05);
                      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Geist", Inter, system-ui, sans-serif;
                    }
                    @media (prefers-color-scheme: dark) {
                      :root {
                        --bg: #000000;
                        --fg: #f2f2f7;
                        --muted: #a1a1a6;
                        --primary: #bf5af2;
                        --primary-fg: #1d0629;
                        --glass: rgba(44, 44, 46, 0.55);
                        --glass-border: rgba(255, 255, 255, 0.14);
                        --chip: rgba(255, 255, 255, 0.08);
                      }
                    }
                    * { box-sizing: border-box; }
                    html { -webkit-font-smoothing: antialiased; }
                    body {
                      min-height: 100vh;
                      margin: 0;
                      display: grid;
                      place-items: center;
                      padding: 24px 18px;
                      background: var(--bg);
                      color: var(--fg);
                      overflow-x: hidden;
                    }
                    /* Soft color blobs behind the glass card */
                    body::before, body::after {
                      content: "";
                      position: fixed;
                      z-index: -1;
                      width: 22rem;
                      height: 22rem;
                      border-radius: 999px;
                      filter: blur(70px);
                      opacity: 0.55;
                      animation: drift 10s ease-in-out infinite;
                    }
                    body::before { top: -6rem; left: -6rem; background: #bf5af2; }
                    body::after { bottom: -7rem; right: -6rem; background: #0a84ff; animation-delay: -5s; }
                    @keyframes drift {
                      0%, 100% { transform: translate(0, 0) scale(1); }
                      50% { transform: translate(30px, -25px) scale(1.12); }
                    }
                    @keyframes pop {
                      from { opacity: 0; transform: translateY(14px) scale(0.94); }
                      to { opacity: 1; transform: none; }
                    }
                    main {
                      width: min(100%, 380px);
                      padding: 28px 22px 22px;
                      border-radius: 34px;
                      background: var(--glass);
                      border: 1px solid var(--glass-border);
                      -webkit-backdrop-filter: blur(30px) saturate(180%);
                      backdrop-filter: blur(30px) saturate(180%);
                      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 24px 60px -20px rgba(0, 0, 0, 0.35);
                      text-align: center;
                      animation: pop 600ms cubic-bezier(0.34, 1.3, 0.5, 1) both;
                    }
                    .brand {
                      display: inline-block;
                      margin-bottom: 14px;
                      padding: 5px 12px;
                      border-radius: 999px;
                      background: var(--chip);
                      font-size: 12px;
                      font-weight: 600;
                      letter-spacing: 0.06em;
                      text-transform: uppercase;
                      color: var(--muted);
                    }
                    h1 {
                      margin: 0;
                      font-size: clamp(24px, 7vw, 28px);
                      line-height: 1.15;
                      font-weight: 700;
                      letter-spacing: -0.02em;
                    }
                    .client-name { color: var(--primary); }
                    p {
                      margin: 8px auto 0;
                      max-width: 300px;
                      color: var(--muted);
                      font-size: 15px;
                      line-height: 1.45;
                    }
                    .qr-frame {
                      position: relative;
                      margin: 22px auto 20px;
                      width: min(100%, 290px);
                      aspect-ratio: 1;
                      display: grid;
                      place-items: center;
                      overflow: hidden;
                      padding: 16px;
                      border-radius: 28px;
                      background: #ffffff;
                      box-shadow: 0 10px 30px -12px rgba(0, 0, 0, 0.3);
                    }
                    img {
                      width: 100%;
                      height: 100%;
                      object-fit: contain;
                      transition: filter 400ms ease, opacity 400ms ease, transform 500ms cubic-bezier(0.34, 1.3, 0.5, 1);
                    }
                    main[data-unlocked="false"] img { filter: blur(10px); opacity: 0.3; transform: scale(0.96); }
                    .lock-layer {
                      position: absolute;
                      inset: 0;
                      display: grid;
                      place-items: center;
                      padding: 22px;
                      background: rgba(255, 255, 255, 0.45);
                      color: #1c1c1e;
                    }
                    main[data-unlocked="true"] .lock-layer { display: none; }
                    .lock-content {
                      display: grid;
                      justify-items: center;
                      gap: 10px;
                      width: min(100%, 200px);
                      font-size: 14px;
                      font-weight: 600;
                      line-height: 1.35;
                    }
                    .lock-icon {
                      display: grid;
                      place-items: center;
                      width: 48px;
                      height: 48px;
                      border-radius: 999px;
                      background: #ffffff;
                      color: #8944ab;
                      box-shadow: 0 6px 18px -6px rgba(0, 0, 0, 0.3);
                    }
                    .lock-icon svg { width: 22px; height: 22px; }
                    .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
                    a, button {
                      display: inline-flex;
                      align-items: center;
                      justify-content: center;
                      min-height: 48px;
                      width: 100%;
                      border: 0;
                      border-radius: 999px;
                      background: var(--primary);
                      color: var(--primary-fg);
                      text-decoration: none;
                      font: inherit;
                      font-size: 15px;
                      font-weight: 600;
                      cursor: pointer;
                      transition: transform 250ms cubic-bezier(0.34, 1.45, 0.5, 1), opacity 150ms ease;
                    }
                    .secondary {
                      background: var(--chip);
                      color: var(--fg);
                    }
                    a:active, button:active { transform: scale(0.95); }
                    a:focus-visible, button:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
                    button:disabled { opacity: 0.4; cursor: not-allowed; }
                    button:disabled:active { transform: none; }
                    .notice {
                      display: inline-block;
                      margin-top: 16px;
                      padding: 8px 14px;
                      border-radius: 999px;
                      background: var(--chip);
                      font-size: 12.5px;
                      color: var(--muted);
                    }
                    @media (prefers-reduced-motion: reduce) {
                      body::before, body::after, main { animation: none; }
                    }
                    @media (max-width: 360px) { .actions { grid-template-columns: 1fr; } }
                  </style>
                </head>
                <body>
                  <main id="qr-card" data-unlocked="false">
                    <span class="brand">M Club Gym</span>
                    <h1>Bienvenido(a) <span class="client-name">{{CLIENT_NAME}}</span></h1>
                    <p id="qr-instruction">Lee las reglas para obtener tu QR.</p>
                    <div class="qr-frame">
                      <img src="{{IMAGE_URL}}" alt="QR de acceso" width="284" height="284" loading="eager" decoding="sync" fetchpriority="high">
                      <div class="lock-layer" aria-hidden="true">
                        <div class="lock-content">
                          <div class="lock-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                              <rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect>
                              <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                            </svg>
                          </div>
                          <span>Lee las reglas para obtener tu QR</span>
                        </div>
                      </div>
                    </div>
                    <div class="actions">
                      <a class="secondary" href="{{RULES_URL}}">Lee las reglas</a>
                      <button id="confirm-button" type="button" disabled>Entendido</button>
                    </div>
                    <p class="notice">Este link solo dura 15 minutos. Toma una captura de tu QR.</p>
                  </main>
                  <script>
                    const rulesKey = "mclub-rules-{{TOKEN}}";
                    const qrCard = document.getElementById("qr-card");
                    const qrInstruction = document.getElementById("qr-instruction");
                    const confirmButton = document.getElementById("confirm-button");
                    const rulesAccepted = localStorage.getItem(rulesKey) === "accepted";

                    if (rulesAccepted) {
                      qrCard?.setAttribute("data-unlocked", "true");
                      if (qrInstruction) {
                        qrInstruction.textContent = "Toma una captura de tu QR de acceso.";
                      }
                      if (confirmButton) {
                        confirmButton.disabled = false;
                      }
                    }

                  </script>
                </body>
                </html>
                """
                .replace("{{CLIENT_NAME}}", safeClientName)
                .replace("{{IMAGE_URL}}", imageUrl)
                .replace("{{RULES_URL}}", rulesUrl)
                .replace("{{TOKEN}}", safeToken);
    }

    private String buildRulesPage(String downloadToken) {
        String safeToken = HtmlUtils.htmlEscape(downloadToken);
        String qrUrl = "/api/membership-qr/" + safeToken;

        return """
                <!doctype html>
                <html lang="es">
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1">
                  <title>Reglas - M Club Gym</title>
                  <style>
                    :root {
                      color-scheme: light;
                      --background: #f2f2f7;
                      --foreground: #1c1c1e;
                      --card: #ffffff;
                      --card-foreground: #1c1c1e;
                      --muted: #f2f2f7;
                      --muted-foreground: #6e6e73;
                      --border: rgba(0, 0, 0, 0.06);
                      --input: rgba(0, 0, 0, 0.08);
                      --primary: #8944ab;
                      --primary-foreground: #ffffff;
                      --ring: #d2a6ea;
                      --radius: 1.1rem;
                      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Geist", Inter, system-ui, sans-serif;
                    }

                    * {
                      box-sizing: border-box;
                    }

                    html {
                      -webkit-font-smoothing: antialiased;
                      text-rendering: geometricPrecision;
                    }

                    body {
                      min-height: 100vh;
                      margin: 0;
                      display: grid;
                      place-items: center;
                      padding: 24px;
                      background: var(--background);
                      color: var(--foreground);
                    }

                    main {
                      width: min(100%, 560px);
                      border: 1px solid var(--border);
                      border-radius: calc(var(--radius) + 4px);
                      padding: 20px;
                      background: var(--card);
                      color: var(--card-foreground);
                      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05), 0 16px 36px rgba(0, 0, 0, 0.06);
                    }

                    h1 {
                      margin: 0;
                      font-size: clamp(24px, 7vw, 32px);
                      line-height: 1.12;
                      letter-spacing: 0;
                      font-weight: 700;
                    }

                    p {
                      margin: 8px 0 0;
                      color: var(--muted-foreground);
                      font-size: 14px;
                      line-height: 1.45;
                    }

                    .rules-list {
                      display: grid;
                      gap: 6px;
                      margin: 16px 0;
                    }

                    .rule-item {
                      display: grid;
                      grid-template-columns: 18px 1fr;
                      gap: 10px;
                      align-items: start;
                      border: 1px solid var(--border);
                      border-radius: var(--radius);
                      padding: 8px 10px;
                      background: var(--card);
                      color: var(--foreground);
                      font-size: 12px;
                      line-height: 1.32;
                      cursor: pointer;
                      transition: border-color 120ms ease, background 120ms ease, box-shadow 120ms ease;
                    }

                    .rule-item:hover {
                      background: var(--muted);
                    }

                    .rule-item:has(input:checked) {
                      border-color: var(--primary);
                      background: var(--muted);
                    }

                    input {
                      width: 16px;
                      height: 16px;
                      margin: 0;
                      appearance: none;
                      display: grid;
                      place-items: center;
                      border: 1px solid var(--input);
                      border-radius: 4px;
                      background: var(--card);
                      accent-color: var(--primary);
                      cursor: pointer;
                    }

                    input:focus-visible {
                      outline: 2px solid var(--ring);
                      outline-offset: 2px;
                    }

                    input:checked {
                      border-color: var(--primary);
                      background: var(--primary);
                    }

                    input:checked::after {
                      content: "";
                      width: 8px;
                      height: 5px;
                      border-left: 2px solid var(--primary-foreground);
                      border-bottom: 2px solid var(--primary-foreground);
                      transform: translateY(-1px) rotate(-45deg);
                    }

                    button {
                      display: inline-flex;
                      align-items: center;
                      justify-content: center;
                      min-height: 44px;
                      width: 100%;
                      border: 1px solid var(--primary);
                      border-radius: var(--radius);
                      background: var(--primary);
                      color: var(--primary-foreground);
                      text-decoration: none;
                      font-weight: 600;
                      font-size: 14px;
                      font-family: inherit;
                      cursor: pointer;
                      transition: opacity 120ms ease, transform 120ms ease;
                    }

                    button:disabled {
                      opacity: 0.5;
                      cursor: not-allowed;
                    }

                    button:not(:disabled):hover {
                      opacity: 0.9;
                    }

                    button:not(:disabled):active {
                      transform: translateY(1px);
                    }

                    button:focus-visible {
                      outline: 2px solid var(--ring);
                      outline-offset: 2px;
                    }

                    @media (max-width: 520px) {
                      body {
                        padding: 16px;
                      }

                      main {
                        padding: 16px;
                      }

                      h1 {
                        font-size: 24px;
                      }

                      .rule-item {
                        font-size: 11.5px;
                        padding: 7px 8px;
                      }
                    }
                  </style>
                </head>
                <body>
                  <main>
                    <h1>Reglas M Club Gym</h1>
                    <p>Marca cada regla para habilitar tu QR de acceso.</p>
                    <div class="rules-list">
                      <label class="rule-item"><input type="checkbox" data-rule><span>El ingreso al gimnasio está permitido únicamente con la mensualidad vigente.</span></label>
                      <label class="rule-item"><input type="checkbox" data-rule><span>Las mensualidades (membresías) no se congelan.</span></label>
                      <label class="rule-item"><input type="checkbox" data-rule><span>Utilice una toalla personal durante el entrenamiento.</span></label>
                      <label class="rule-item"><input type="checkbox" data-rule><span>Dejar las máquinas libre de sudor.</span></label>
                      <label class="rule-item"><input type="checkbox" data-rule><span>Reacomode las pesas, discos, mancuernas y accesorios en su lugar al finalizar.</span></label>
                      <label class="rule-item"><input type="checkbox" data-rule><span>No deje caer las pesas de forma intencional ni haga un uso inadecuado de los equipos.</span></label>
                      <label class="rule-item"><input type="checkbox" data-rule><span>Mantenga una conducta respetuosa con el personal y los demás miembros del gimnasio.</span></label>
                      <label class="rule-item"><input type="checkbox" data-rule><span>Está prohibido fumar, consumir bebidas alcohólicas o sustancias prohibidas dentro de las instalaciones.</span></label>
                      <label class="rule-item"><input type="checkbox" data-rule><span>El gimnasio no se responsabiliza por objetos personales olvidados o extraviados. Se recomienda no traer objetos de valor.</span></label>
                      <label class="rule-item"><input type="checkbox" data-rule><span>El gimnasio no se responsabiliza de accidentes ocurridos. Preguntar al personal sobre el uso correcto de las máquinas.</span></label>
                      <label class="rule-item"><input type="checkbox" data-rule><span>Mantenga el orden y contribuya a conservar nuestras instalaciones en óptimas condiciones.</span></label>
                    </div>
                    <button id="return-button" type="button" disabled>Marca todas las reglas</button>
                  </main>
                  <script>
                    const rulesKey = "mclub-rules-{{TOKEN}}";
                    const checklistKey = `${rulesKey}-checks`;
                    const qrUrl = "{{QR_URL}}";
                    const ruleChecks = Array.from(document.querySelectorAll("[data-rule]"));
                    const returnButton = document.getElementById("return-button");

                    let savedChecks = [];
                    try {
                      savedChecks = JSON.parse(localStorage.getItem(checklistKey) || "[]");
                    } catch {
                      savedChecks = [];
                    }

                    ruleChecks.forEach((check, index) => {
                      check.checked = savedChecks.includes(index);
                    });

                    function syncRules() {
                      const checkedIndexes = ruleChecks
                        .map((check, index) => check.checked ? index : null)
                        .filter((index) => index !== null);
                      const complete = checkedIndexes.length === ruleChecks.length;

                      localStorage.setItem(checklistKey, JSON.stringify(checkedIndexes));
                      if (complete) {
                        localStorage.setItem(rulesKey, "accepted");
                      } else {
                        localStorage.removeItem(rulesKey);
                      }

                      if (returnButton) {
                        returnButton.disabled = !complete;
                        returnButton.textContent = complete ? "Ver mi QR" : "Marca todas las reglas";
                      }
                    }

                    ruleChecks.forEach((check) => {
                      check.addEventListener("change", syncRules);
                    });

                    returnButton?.addEventListener("click", () => {
                      if (!returnButton.disabled) {
                        window.location.href = qrUrl;
                      }
                    });

                    syncRules();
                  </script>
                </body>
                </html>
                """
                .replace("{{TOKEN}}", safeToken)
                .replace("{{QR_URL}}", qrUrl);
    }

    private com.example.gym.entity.User authenticatedUser(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return principal.getUser();
        }
        return null;
    }
}
