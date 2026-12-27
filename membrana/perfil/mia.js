/* ==========================================================================
   MEMBRANA // MIA — CONTROLADOR DE NOVELA LIGERA (DUEÑO + VISITANTE)
   ==========================================================================
   Ruta de imágenes (1:1, cualquier tamaño original):
     ./assets/mia/{mood}_{intensity}.{webp|png|jpg}
   Ejemplos:
     ./assets/mia/neutral_1.jpg
     ./assets/mia/judging_1.jpg
     ./assets/mia/judging_3.jpg
     ./assets/mia/thinking_1.jpg
     ./assets/mia/serious_2.jpg
     ./assets/mia/happy_1.jpg
   Fallback automático: {mood}_{intensity} -> {mood}_1 -> neutral_1 -> placeholder.
   ========================================================================== */

(function () {
  "use strict";

  const SPRITE_BASE = "./assets/mia/";
  const SPRITE_EXTS = ["webp", "png", "jpg", "jpeg"];
  const VISIT_STORAGE_KEY = "membrana_mia_profile_visits";

  const state = {
    mounted: false,
    isOwner: false,
    isOpen: false,
    isBusy: false,
    limitReached: false,
    lang: "es",
    mood: "neutral",
    intensity: 1,
    supabase: null,
    session: null,
    player: null,
    context: {},
    typeTimer: null,
    fullText: "",
    spriteCache: new Map(),
    els: {},
  };

  /* ------------------------------------------------------------------------
     UTILIDADES DE IMAGEN CON FALLBACK AUTOMÁTICO
     ------------------------------------------------------------------------ */
  function preloadUrl(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(url);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  async function resolveSpriteUrl(mood, intensity) {
    const cleanMood = ["neutral", "judging", "thinking", "serious", "happy"].includes(mood)
      ? mood
      : "neutral";
    const lvl = Math.max(1, Math.min(3, Number(intensity) || 1));
    const cacheKey = `${cleanMood}_${lvl}`;

    if (state.spriteCache.has(cacheKey)) {
      return state.spriteCache.get(cacheKey);
    }

    const candidates = [];
    for (let i = lvl; i >= 1; i--) {
      candidates.push(`${cleanMood}_${i}`);
    }
    if (cleanMood !== "neutral") {
      candidates.push("neutral_1");
    }

    for (const stem of candidates) {
      for (const ext of SPRITE_EXTS) {
        const url = `${SPRITE_BASE}${stem}.${ext}`;
        const ok = await preloadUrl(url);
        if (ok) {
          state.spriteCache.set(cacheKey, ok);
          return ok;
        }
      }
    }

    state.spriteCache.set(cacheKey, null);
    return null;
  }

  async function setExpression(mood, intensity = 1) {
    state.mood = mood || "neutral";
    state.intensity = Math.max(1, Math.min(3, Number(intensity) || 1));

    const { portraitBtn, portraitImg } = state.els;
    if (!portraitBtn || !portraitImg) return;

    const url = await resolveSpriteUrl(state.mood, state.intensity);

    if (!url) {
      portraitBtn.classList.add("is-fallback");
    } else {
      portraitBtn.classList.remove("is-fallback");
      if (portraitImg.getAttribute("src") !== url) {
        portraitImg.classList.add("is-swapping");
        setTimeout(() => {
          portraitImg.setAttribute("src", url);
          portraitImg.classList.remove("is-swapping");
        }, 90);
      }
    }

    if ((state.mood === "judging" || state.mood === "serious") && state.intensity === 3) {
      portraitBtn.classList.remove("mia-hit-shake");
      void portraitBtn.offsetWidth;
      portraitBtn.classList.add("mia-hit-shake");
    }
  }

  /* ------------------------------------------------------------------------
     SINCRONIZACIÓN DE TEMA CON #profileShell
     ------------------------------------------------------------------------ */
  function syncThemeColors() {
    const shell = document.getElementById("profileShell");
    const dock = state.els.dock;
    if (!shell || !dock) return;

    const cs = getComputedStyle(shell);
    const vars = [
      ["--paper", "--mia-bg"],
      ["--card-bg", "--mia-surface"],
      ["--ink", "--mia-ink"],
      ["--muted", "--mia-muted"],
      ["--border", "--mia-border"],
      ["--accent", "--mia-accent"],
    ];

    vars.forEach(([srcVar, dstVar]) => {
      const val = cs.getPropertyValue(srcVar).trim();
      if (val) dock.style.setProperty(dstVar, val);
    });
  }

  /* ------------------------------------------------------------------------
     EFECTO TYPEWRITER
     ------------------------------------------------------------------------ */
  function stopTypewriter(finishImmediately = false) {
    if (state.typeTimer) {
      clearInterval(state.typeTimer);
      state.typeTimer = null;
    }
    if (finishImmediately && state.els.dialogueText) {
      state.els.dialogueText.textContent = state.fullText;
    }
  }

  function typeDialogue(text) {
    stopTypewriter(false);
    state.fullText = String(text || "");

    const textEl = state.els.dialogueText;
    const boxEl = state.els.dialogueBox;
    if (!textEl) return;

    textEl.textContent = "";
    let idx = 0;

    state.typeTimer = setInterval(() => {
      idx += 1;
      textEl.textContent = state.fullText.slice(0, idx);
      if (boxEl) boxEl.scrollTop = boxEl.scrollHeight;
      if (idx >= state.fullText.length) {
        stopTypewriter(false);
      }
    }, 17);
  }

  /* ------------------------------------------------------------------------
     CONSTRUCCIÓN DEL DOM
     ------------------------------------------------------------------------ */
  function buildDom() {
    if (state.mounted) return;

    const dock = document.createElement("aside");
    dock.className = "mia-dock";
    dock.id = "miaDock";
    dock.setAttribute("aria-label", "Mia");

    dock.innerHTML = `
      <div class="mia-peek-bubble" id="miaPeekBubble" role="button" tabindex="0"></div>

      <section class="mia-hud" id="miaHud" aria-live="polite">
        <header class="mia-hud-head">
          <div class="mia-identity">
            <span class="mia-dot" aria-hidden="true"></span>
            <span class="mia-name">Mia</span>
            <span class="mia-typing-label" id="miaTypingLabel">escribiendo...</span>
          </div>
          <button type="button" class="mia-close-btn" id="miaCloseBtn" aria-label="Minimizar">✕</button>
        </header>

        <div class="mia-dialogue-box" id="miaDialogueBox" title="Clic para completar texto">
          <div class="mia-last-user" id="miaLastUser" style="display:none;"></div>
          <p class="mia-dialogue-text" id="miaDialogueText"></p>
        </div>

        <div class="mia-quick-row" id="miaQuickRow"></div>

        <form class="mia-input-form" id="miaInputForm">
          <input
            type="text"
            class="mia-input"
            id="miaInput"
            maxlength="400"
            autocomplete="off"
            placeholder="Escríbele a Mia..."
            aria-label="Mensaje para Mia"
          />
          <button type="submit" class="mia-send-btn" id="miaSendBtn">Enviar</button>
        </form>
      </section>

      <button type="button" class="mia-portrait-btn is-fallback" id="miaPortraitBtn" aria-label="Hablar con Mia">
        <img class="mia-portrait-img" id="miaPortraitImg" alt="Mia" />
        <div class="mia-portrait-fallback" aria-hidden="true">
          <span class="mia-fallback-initial">M</span>
          <span class="mia-fallback-name">MIA</span>
        </div>
      </button>
    `;

    document.body.appendChild(dock);

    state.els = {
      dock,
      peekBubble: dock.querySelector("#miaPeekBubble"),
      hud: dock.querySelector("#miaHud"),
      typingLabel: dock.querySelector("#miaTypingLabel"),
      closeBtn: dock.querySelector("#miaCloseBtn"),
      dialogueBox: dock.querySelector("#miaDialogueBox"),
      lastUser: dock.querySelector("#miaLastUser"),
      dialogueText: dock.querySelector("#miaDialogueText"),
      quickRow: dock.querySelector("#miaQuickRow"),
      inputForm: dock.querySelector("#miaInputForm"),
      input: dock.querySelector("#miaInput"),
      sendBtn: dock.querySelector("#miaSendBtn"),
      portraitBtn: dock.querySelector("#miaPortraitBtn"),
      portraitImg: dock.querySelector("#miaPortraitImg"),
    };

    // Eventos
    state.els.portraitBtn.addEventListener("click", () => {
      if (state.isOpen) {
        closeHud();
      } else {
        openHud();
      }
    });

    state.els.peekBubble.addEventListener("click", () => openHud());
    state.els.closeBtn.addEventListener("click", () => closeHud());

    state.els.dialogueBox.addEventListener("click", () => {
      if (state.typeTimer) stopTypewriter(true);
    });

    state.els.inputForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const msg = state.els.input.value.trim();
      if (!msg || state.isBusy || state.limitReached || !state.isOwner) return;
      state.els.input.value = "";
      sendOwnerMessage(msg);
    });

    // Sincronizar cambios de tema en #profileShell
    const shell = document.getElementById("profileShell");
    if (shell) {
      const obs = new MutationObserver(() => syncThemeColors());
      obs.observe(shell, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    }

    syncThemeColors();
    state.mounted = true;
  }

  function openHud() {
    state.isOpen = true;
    state.els.dock.classList.add("is-open");
    state.els.dock.classList.remove("is-peeking");

    if (state.isOwner) {
      if (!state.fullText) {
        const opening = pickOwnerOpening();
        setExpression(opening.mood, opening.intensity);
        typeDialogue(opening.text);
        renderOwnerQuickChips();
      }
      if (!state.limitReached) {
        setTimeout(() => state.els.input?.focus(), 180);
      }
    } else {
      startVisitorDialogue();
    }
  }

  function closeHud() {
    state.isOpen = false;
    state.els.dock.classList.remove("is-open");
  }

  function setQuickButtons(items) {
    const row = state.els.quickRow;
    if (!row) return;
    row.innerHTML = "";

    items.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mia-chip-btn";
      btn.textContent = item.label;
      btn.addEventListener("click", item.onClick);
      row.appendChild(btn);
    });
  }

  /* ------------------------------------------------------------------------
     MODO DUEÑO (CONECTADO A GEMINI FLASH VÍA EDGE FUNCTION)
     ------------------------------------------------------------------------ */
  function pickOwnerOpening() {
    const en = state.lang === "en";
    const ctx = state.context || {};
    const losses = Number(ctx.loss_streak || 0);
    const name = state.player?.riot_name || "";

    if (losses >= 2) {
      return {
        mood: "judging",
        intensity: losses >= 3 ? 2 : 1,
        text: en
          ? `${losses} losses in a row${name ? `, ${name}` : ""}. Want to look at what's going wrong or are we blaming the jungler again?`
          : `Llevas ${losses} derrotas seguidas${name ? `, ${name}` : ""}. ¿Revisamos qué está fallando o le echamos la culpa al jungla otra vez?`,
      };
    }

    if (ctx.elo_gate) {
      return {
        mood: "serious",
        intensity: 1,
        text: en
          ? "Your next rank is locked behind Elo right now. Tell me what champion you're climbing with and let's clean up your games."
          : "Tu siguiente ascenso está frenado por Elo ahora mismo. Dime con qué campeón estás subiendo y afinamos tus partidas.",
      };
    }

    if (ctx.active_quest || ctx.weekly_bounty) {
      return {
        mood: "neutral",
        intensity: 1,
        text: en
          ? "I saw you still have an active objective on your profile. Need a hand knocking it out?"
          : "Vi que todavía tienes una misión pendiente por aquí. ¿Te echo una mano para sacarla rápido?",
      };
    }

    return {
      mood: "neutral",
      intensity: 1,
      text: en
        ? `Hey${name ? ` ${name}` : ""}. Reviewing your profile or looking for something to improve today?`
        : `Ey${name ? `, ${name}` : ""}. ¿Revisando tu perfil o buscando qué pulir hoy?`,
    };
  }

  function renderOwnerQuickChips() {
    const en = state.lang === "en";
    const chips = [
      {
        label: en ? "Review my last 5" : "Analiza mis últimas 5",
        prompt: en
          ? "Take a look at my last 5 matches and tell me honestly what I should fix first."
          : "Revisa mis últimas 5 partidas y dime con sinceridad qué debería corregir primero.",
      },
      {
        label: en ? "Help with my quest" : "Ayuda con mi misión",
        prompt: en
          ? "How should I approach my active quest or weekly contract right now?"
          : "¿Cómo me recomiendas encarar mi misión activa o contrato semanal?",
      },
      {
        label: en ? "Check my pool" : "Revisa mi pool",
        prompt: en
          ? "What do you think of my current champion pool for climbing?"
          : "¿Qué opinas de mi champion pool actual para subir?",
      },
    ];

    setQuickButtons(
      chips.map((c) => ({
        label: c.label,
        onClick: () => sendOwnerMessage(c.prompt),
      })),
    );
  }

  async function sendOwnerMessage(message) {
    if (!state.supabase || !state.player?.id) return;

    state.isBusy = true;
    state.els.hud.classList.add("is-typing");
    state.els.input.disabled = true;
    state.els.sendBtn.disabled = true;
    state.els.lastUser.textContent = message;
    state.els.lastUser.style.display = "block";
    setQuickButtons([]);

    setExpression("thinking", 1);

    try {
      const { data, error } = await state.supabase.functions.invoke("mia-chat", {
        body: {
          player_id: state.player.id,
          message,
          context: {
            ...state.context,
            lang: state.lang,
          },
        },
      });

      if (error || !data?.ok) {
        const fallback = state.lang === "en"
          ? "Give me a moment, my connection blinked. Try again?"
          : "Dame un segundo, se cortó la señal por aquí. ¿Lo intentas otra vez?";
        setExpression("thinking", 1);
        typeDialogue(fallback);
      } else {
        setExpression(data.mood || "neutral", data.intensity || 1);
        typeDialogue(data.reply || "...");

        if (data.limit_reached) {
          state.limitReached = true;
          state.els.inputForm.classList.add("is-hidden");
        }
      }
    } catch {
      setExpression("thinking", 1);
      typeDialogue(
        state.lang === "en"
          ? "Lost you for a second. Say that again?"
          : "Te perdí un segundo. ¿Me lo repites?",
      );
    } finally {
      state.isBusy = false;
      state.els.hud.classList.remove("is-typing");
      if (!state.limitReached) {
        state.els.input.disabled = false;
        state.els.sendBtn.disabled = false;
        state.els.input.focus();
      }
    }
  }

  /* ------------------------------------------------------------------------
     MODO VISITANTE (0 CONSUMO DE API)
     ------------------------------------------------------------------------ */
  function incrementVisitCount() {
    try {
      const cur = Number(sessionStorage.getItem(VISIT_STORAGE_KEY) || "0") + 1;
      sessionStorage.setItem(VISIT_STORAGE_KEY, String(cur));
      return cur;
    } catch {
      return 1;
    }
  }

  function startVisitorDialogue() {
    const en = state.lang === "en";
    const targetName = state.player?.riot_name || (en ? "this player" : "este jugador");
    const visits = Number(sessionStorage.getItem(VISIT_STORAGE_KEY) || "1");

    state.els.inputForm.classList.add("is-hidden");
    state.els.lastUser.style.display = "none";

    setExpression("judging", visits >= 3 ? 2 : 1);

    const line = visits >= 3
      ? (en
        ? `Third profile already... scouting ${targetName} or looking for a spot on the roster?`
        : `Ya vas varios perfiles seguidos... ¿estudiando a ${targetName} o buscando un lugar en BLANK?`)
      : (en
        ? `Looking for something? You've been staring at ${targetName}'s profile for a while.`
        : `¿Buscas algo? Llevas rato mirando el perfil de ${targetName}.`);

    typeDialogue(line);

    const actions = [
      {
        label: en ? "Check Champion Pool" : "Ver su Champion Pool",
        onClick: () => {
          setExpression("neutral", 1);
          typeDialogue(en ? "Take a look, then." : "Échale un ojo, entonces.");
          const poolBtn = document.querySelector("[data-open-pool], #openPoolBtn, .pool-trigger-btn");
          if (poolBtn) poolBtn.click();
        },
      },
      {
        label: en ? "Go to [LoL Vault]" : "Ir a [LoL Vault]",
        onClick: () => {
          window.location.href = "../vault/";
        },
      },
      {
        label: en ? "Just browsing" : "Nada, solo miraba",
        onClick: () => {
          setExpression("judging", 2);
          typeDialogue(en ? "Sure. I'll still be right here." : "Claro. Igual me quedo por aquí viendo.");
          setQuickButtons([]);
          setTimeout(() => closeHud(), 2000);
        },
      },
    ];

    setQuickButtons(actions);
  }

  /* ------------------------------------------------------------------------
     API PÚBLICA: window.MembranaMia.mount(...)
     ------------------------------------------------------------------------ */
  function mount(options = {}) {
    buildDom();

    state.supabase = options.supabase || state.supabase;
    state.session = options.session || null;
    state.player = options.player || null;
    state.isOwner = Boolean(options.isOwner);
    state.context = options.context || {};
    state.lang = (options.lang || document.documentElement.lang || "es").toLowerCase().startsWith("en")
      ? "en"
      : "es";

    state.limitReached = false;
    state.fullText = "";
    state.els.lastUser.style.display = "none";
    state.els.typingLabel.textContent = state.lang === "en" ? "typing..." : "escribiendo...";
    state.els.input.placeholder = state.lang === "en" ? "Write to Mia..." : "Escríbele a Mia...";
    state.els.sendBtn.textContent = state.lang === "en" ? "Send" : "Enviar";

    syncThemeColors();

    const { dock, peekBubble, inputForm } = state.els;

    if (state.isOwner) {
      inputForm.classList.remove("is-hidden");

      const ctx = state.context || {};
      const shouldPrompt = Number(ctx.loss_streak || 0) >= 2 || Boolean(ctx.elo_gate) || Boolean(ctx.active_quest);
      const opening = pickOwnerOpening();

      setExpression(opening.mood, opening.intensity);
      peekBubble.textContent = state.lang === "en"
        ? "Got a minute? Look at your profile."
        : "¿Tienes un minuto? Mira tu perfil.";
      peekBubble.classList.add("has-hover-text");

      setTimeout(() => {
        dock.classList.add("is-visible");
        if (shouldPrompt) {
          dock.classList.add("is-peeking");
        }
      }, 1400);
    } else {
      inputForm.classList.add("is-hidden");
      const visits = incrementVisitCount();

      setExpression("judging", visits >= 3 ? 2 : 1);
      peekBubble.textContent = visits >= 3
        ? (state.lang === "en" ? "Still snooping around?" : "¿Sigues husmeando por aquí?")
        : (state.lang === "en" ? "Looking for something?" : "¿Buscas algo?");
      peekBubble.classList.add("has-hover-text");

      // En modo visitante aparece silenciosa tras un breve instante
      const delay = visits >= 2 ? 1200 : 2400;
      setTimeout(() => {
        dock.classList.add("is-visible");
      }, delay);
    }
  }

  function setLang(lang) {
    state.lang = String(lang || "es").toLowerCase().startsWith("en") ? "en" : "es";
    if (!state.mounted) return;
    state.els.typingLabel.textContent = state.lang === "en" ? "typing..." : "escribiendo...";
    state.els.input.placeholder = state.lang === "en" ? "Write to Mia..." : "Escríbele a Mia...";
    state.els.sendBtn.textContent = state.lang === "en" ? "Send" : "Enviar";
  }

  window.MembranaMia = {
    mount,
    open: openHud,
    close: closeHud,
    setExpression,
    setLang,
  };
})();
