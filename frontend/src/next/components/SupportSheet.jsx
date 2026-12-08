import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChatDots, ChevronLeft, ChevronRight, Pencil as PencilSimple, SendHorizontal } from "@/next/components/icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/next/components/ui/avatar";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/next/components/ui/sheet";
import { prefersNoMotion } from "@/next/hooks/useMotion";
import { useAuth } from "@/contexts/AuthContext";
import {
  getPresence,
  listMySupportMessages,
  listSupportConversations,
  listSupportMessagesWith,
  listUsers,
  markMySupportRead,
  markSupportConversationRead,
  replyToSupportConversation,
  sendSupportMessage,
} from "@/lib/api";
import { clockTime, dayLabel, isSameDay, presenceLabel, shortStamp } from "@/lib/time";
import { cn } from "@/lib/utils";

const THREAD_POLL_MS = 4000;
// Messages per page; must match the server (SupportService).
const PAGE_SIZE = 50;
const INBOX_POLL_MS = 6000;
const PRESENCE_POLL_MS = 5000;

function initialsOf(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

/** Runs `task` now and every `ms` while the page is visible (and again when it becomes visible). */
function usePolling(task, ms, enabled = true) {
  const taskRef = useRef(task);
  taskRef.current = task;
  useEffect(() => {
    if (!enabled) return undefined;
    const run = () => {
      if (document.visibilityState === "visible") taskRef.current();
    };
    run();
    const timer = setInterval(run, ms);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [ms, enabled]);
}

/** How much of the bottom of the screen the on-screen keyboard covers (0 without keyboard). */
function useKeyboardInset(active) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return undefined;
    const update = () => {
      const covered = Math.round(window.innerHeight - viewport.height - viewport.offsetTop);
      // Small differences are browser bars, not a keyboard.
      setInset(covered > 100 ? covered : 0);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      setInset(0);
    };
  }, [active]);
  return inset;
}

function PersonAvatar({ name, avatar, online, className }) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <Avatar className="size-full">
        {avatar && <AvatarImage src={avatar} alt="" />}
        <AvatarFallback className="bg-primary/12 text-sm font-semibold text-primary">{initialsOf(name)}</AvatarFallback>
      </Avatar>
      {online && (
        <span
          aria-hidden="true"
          className="absolute right-0 bottom-0 size-3 rounded-full bg-ios-green ring-2 ring-white/90 dark:ring-neutral-900"
        />
      )}
    </span>
  );
}

/** The bubbles. Memoized so typing in the composer does not redraw the conversation. */
const MessageList = memo(function MessageList({ messages, incomingFromSupport }) {
  const rows = [];
  messages.forEach((message, index, all) => {
    const previous = all[index - 1];
    const next = all[index + 1];
    if (!previous || !isSameDay(previous.createdAt, message.createdAt)) {
      rows.push(
        <p key={`day-${message.id}`} className="py-2 text-center text-xs font-medium text-muted-foreground">
          {dayLabel(message.createdAt)}
        </p>
      );
    }
    const mine = message.fromSupport !== incomingFromSupport;
    const endsRun =
      !next ||
      next.fromSupport !== message.fromSupport ||
      clockTime(next.createdAt) !== clockTime(message.createdAt) ||
      !isSameDay(next.createdAt, message.createdAt);
    rows.push(
      <div key={message.id} className={cn("flex flex-col", mine ? "items-end" : "items-start", endsRun ? "mb-2" : "mb-0.5")}>
        <div
          className={cn(
            "max-w-[82%] rounded-[1.3rem] px-3.5 py-2 text-[15px] leading-snug break-words whitespace-pre-wrap",
            mine
              ? "rounded-br-md bg-primary text-primary-foreground"
              : "rounded-bl-md bg-foreground/[0.07] text-foreground"
          )}
        >
          {message.body}
        </div>
        {endsRun && <span className="mt-0.5 px-1 text-[11px] text-muted-foreground">{clockTime(message.createdAt)}</span>}
      </div>
    );
  });
  return rows;
});

// Browsers that grow a textarea with its text on their own (no measuring on every key).
const AUTO_SIZING = typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content");

/** The text box and send button. Keeps its own text so each key only redraws this. */
const Composer = memo(function Composer({ onSend }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const inputRef = useRef(null);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input || AUTO_SIZING) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  }, [text]);

  const submit = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const ok = await onSend(body);
    if (ok) setText("");
    setSending(false);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event) => {
    // Enter sends on computers; on touch screens it adds a line (the send button sends).
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex shrink-0 items-end gap-2 border-t border-foreground/10 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]"
    >
      <textarea
        ref={inputRef}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        rows={1}
        maxLength={2000}
        placeholder="Escribe un mensaje"
        aria-label="Mensaje"
        enterKeyHint="send"
        // text-base (16px) on purpose: smaller text makes iOS Safari zoom in on focus.
        className="max-h-30 min-h-11 flex-1 resize-none rounded-[1.4rem] bg-foreground/[0.06] px-4 py-2.5 text-base outline-none [field-sizing:content] placeholder:text-muted-foreground focus-visible:bg-foreground/[0.08] focus-visible:ring-2 focus-visible:ring-ring/50"
      />
      <button
        type="submit"
        disabled={!text.trim() || sending}
        aria-label="Enviar mensaje"
        className="glass-tint flex size-11 shrink-0 items-center justify-center rounded-full transition-[scale,opacity] duration-300 ease-[cubic-bezier(0.34,1.45,0.5,1)] outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90 disabled:scale-90 disabled:opacity-40"
      >
        <SendHorizontal className="size-5" weight="fill" />
      </button>
    </form>
  );
});

/** One conversation: bubbles + composer. `incomingFromSupport` says which side is "them". */
function Thread({ api, incomingFromSupport, onRead, emptyText }) {
  const [messages, setMessages] = useState(null); // null while the first load runs
  const [error, setError] = useState(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const listRef = useRef(null);
  const contentRef = useRef(null);
  const stickRef = useRef(true); // keep the newest message in view
  const lastTopRef = useRef(0);
  const lastIdRef = useRef(0);
  const markedRef = useRef(0);
  const loadingOlderRef = useRef(false);
  const firstScrollRef = useRef(true);
  const restoreRef = useRef(null); // keeps the reading position when older messages are added on top
  const apiRef = useRef(api);
  apiRef.current = api;
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const merge = useCallback((incoming) => {
    setMessages((current) => {
      const base = current ?? [];
      const known = new Set(base.map((message) => message.id));
      const fresh = incoming.filter((message) => !known.has(message.id));
      return fresh.length || current === null ? [...base, ...fresh] : current;
    });
  }, []);

  usePolling(
    async () => {
      try {
        const first = lastIdRef.current === 0;
        const data = await apiRef.current.list(lastIdRef.current || null);
        setError(null);
        // The cursor only moves with what the server returned (never with a message I just sent),
        // so a reply that arrived at the same moment is not skipped.
        if (data.length) lastIdRef.current = data[data.length - 1].id;
        if (first) setHasOlder(data.length >= PAGE_SIZE);
        merge(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "No se pudo cargar el chat");
        setMessages((current) => current ?? []);
      }
    },
    THREAD_POLL_MS
  );

  const loadOlder = useCallback(async () => {
    const list = listRef.current;
    if (loadingOlderRef.current || !list) return;
    const oldest = messagesRef.current?.[0]?.id;
    if (!oldest) return;
    // Reading back in time: new messages no longer pull the view down until they return.
    stickRef.current = false;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const data = await apiRef.current.list(null, oldest);
      setHasOlder(data.length >= PAGE_SIZE);
      if (data.length) {
        restoreRef.current = { height: list.scrollHeight, top: list.scrollTop };
        setMessages((current) => {
          const known = new Set((current ?? []).map((message) => message.id));
          return [...data.filter((message) => !known.has(message.id)), ...(current ?? [])];
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar mensajes anteriores");
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, []);

  // Tell the server the incoming messages were seen (once per newest message).
  useEffect(() => {
    if (!messages) return;
    const unseen = messages.filter((message) => message.fromSupport === incomingFromSupport && !message.readAt);
    const newest = unseen.length ? unseen[unseen.length - 1].id : 0;
    if (newest > markedRef.current && document.visibilityState === "visible") {
      markedRef.current = newest;
      apiRef.current
        .markRead()
        .then(() => onReadRef.current?.())
        .catch(() => {});
    }
  }, [messages, incomingFromSupport]);

  const toBottom = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = list.scrollHeight;
    lastTopRef.current = list.scrollTop;
  }, []);

  // New messages: older ones added on top keep the reading position; otherwise follow the
  // newest one, unless the reader scrolled up (my own message always brings me down).
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !messages) return;
    const restore = restoreRef.current;
    if (restore) {
      restoreRef.current = null;
      list.scrollTop = restore.top + (list.scrollHeight - restore.height);
      lastTopRef.current = list.scrollTop;
      return;
    }
    const last = messages[messages.length - 1];
    if (last && last.fromSupport !== incomingFromSupport) stickRef.current = true;
    if (!stickRef.current) return;
    if (firstScrollRef.current || prefersNoMotion()) {
      firstScrollRef.current = false;
      toBottom();
    } else {
      // New messages glide down as before; if the layout still moves, the observer below
      // lands on the very bottom.
      list.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
    }
  }, [messages, incomingFromSupport, toBottom]);

  // The keyboard opening, the text box shrinking after sending, the sheet settling...: while
  // following the conversation, stay at the very bottom whatever changes size.
  useEffect(() => {
    const list = listRef.current;
    const content = contentRef.current;
    if (!list || !content || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      if (stickRef.current) toBottom();
    });
    observer.observe(list);
    observer.observe(content);
    return () => observer.disconnect();
  }, [toBottom]);

  const send = useCallback(
    async (body) => {
      setError(null);
      try {
        const sent = await apiRef.current.send(body);
        stickRef.current = true;
        merge([sent]);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "No se pudo enviar");
        return false;
      }
    },
    [merge]
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={listRef}
        onScroll={(event) => {
          const list = event.currentTarget;
          const top = list.scrollTop;
          const nearBottom = list.scrollHeight - top - list.clientHeight < 80;
          // Only the reader scrolling up stops the following; our own jumps never do.
          if (nearBottom) stickRef.current = true;
          else if (top < lastTopRef.current - 2) stickRef.current = false;
          lastTopRef.current = top;
          if (top < 200 && hasOlder) loadOlder();
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2"
        role="log"
        aria-live="polite"
        aria-label="Mensajes"
      >
        <div ref={contentRef}>
          {messages === null ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Cargando…</p>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-primary/12 text-primary">
                <ChatDots className="size-6" weight="fill" />
              </span>
              <p className="text-[15px] text-muted-foreground text-balance">{emptyText}</p>
            </div>
          ) : (
            <>
              {hasOlder && (
                <div className="flex justify-center pb-2">
                  <button
                    type="button"
                    onClick={loadOlder}
                    disabled={loadingOlder}
                    className="h-8 rounded-full bg-foreground/[0.06] px-3.5 text-[13px] font-medium text-primary outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground"
                  >
                    {loadingOlder ? "Cargando…" : "Ver mensajes anteriores"}
                  </button>
                </div>
              )}
              <MessageList messages={messages} incomingFromSupport={incomingFromSupport} />
            </>
          )}
        </div>
      </div>

      {error && (
        <p className="px-5 pb-1 text-center text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <Composer onSend={send} />
    </div>
  );
}

/** The support account's inbox: who is online (tap to write) and the conversations. */
function Inbox({ conversations, people, presence, myId, onOpen, onNew }) {
  const online = people.filter((person) => person.id !== myId && presence[person.id]?.active);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      <button
        type="button"
        onClick={onNew}
        className="mb-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary/12 text-[15px] font-semibold text-primary outline-none transition-transform active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring"
      >
        <PencilSimple className="size-5" weight="bold" />
        Nuevo mensaje
      </button>

      {online.length > 0 && (
        <section aria-label="En línea ahora" className="pb-2">
          <h3 className="px-1 pb-2 text-[13px] font-medium tracking-wide text-muted-foreground uppercase">
            En línea ahora · {online.length}
          </h3>
          <ul className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
            {online.map((person) => (
              <li key={person.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => onOpen({ userId: person.id, name: person.name || person.username, username: person.username })}
                  className="flex w-16 flex-col items-center gap-1 rounded-2xl py-1 outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <PersonAvatar name={person.name || person.username} avatar={person.avatar} online className="size-12" />
                  <span className="w-full truncate text-center text-xs text-foreground">
                    {(person.name || person.username).split(" ")[0]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <h3 className="px-1 pb-2 text-[13px] font-medium tracking-wide text-muted-foreground uppercase">Conversaciones</h3>
      {conversations === null ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Cargando…</p>
      ) : conversations.length === 0 ? (
        <p className="rounded-3xl bg-foreground/[0.04] px-5 py-8 text-center text-[15px] text-muted-foreground text-balance">
          Nadie ha escrito todavía. Cuando alguien lo haga, lo verás aquí.
        </p>
      ) : (
        <ul className="rounded-3xl bg-foreground/[0.04] px-3">
          {conversations.map((conversation) => {
            const person = people.find((item) => item.id === conversation.userId);
            const name = conversation.name || conversation.username;
            return (
              <li key={conversation.userId} className="group/row">
                <button
                  type="button"
                  onClick={() => onOpen({ userId: conversation.userId, name, username: conversation.username })}
                  className="flex w-full items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <PersonAvatar
                    name={name}
                    avatar={person?.avatar}
                    online={Boolean(presence[conversation.userId]?.active)}
                    className="size-11"
                  />
                  <span className="flex min-w-0 flex-1 items-center gap-2 border-b border-foreground/10 py-3 group-last/row:border-0">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn("truncate", conversation.unread > 0 ? "font-semibold" : "font-medium")}>{name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{shortStamp(conversation.lastAt)}</span>
                      </span>
                      <span
                        className={cn(
                          "block truncate text-sm",
                          conversation.unread > 0 ? "text-foreground" : "text-muted-foreground"
                        )}
                      >
                        {conversation.lastFromSupport && "Tú: "}
                        {conversation.lastMessage}
                      </span>
                    </span>
                    {conversation.unread > 0 ? (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
                        {conversation.unread}
                      </span>
                    ) : (
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" weight="bold" />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Everyone support can write to, online people first. Picking one opens (or starts) their chat. */
function PeoplePicker({ people, presence, myId, onPick }) {
  const list = people
    .filter((person) => person.id !== myId && person.enabled && person.role !== "ACCESS")
    .sort((a, b) => {
      const onlineDiff = Number(Boolean(presence[b.id]?.active)) - Number(Boolean(presence[a.id]?.active));
      return onlineDiff || (a.name || a.username).localeCompare(b.name || b.username, "es");
    });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      {list.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Cargando…</p>
      ) : (
        <ul className="rounded-3xl bg-foreground/[0.04] px-3">
          {list.map((person) => {
            const name = person.name || person.username;
            const status = presenceLabel(presence[person.id]);
            return (
              <li key={person.id} className="group/row">
                <button
                  type="button"
                  onClick={() => onPick({ userId: person.id, name, username: person.username })}
                  className="flex w-full items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <PersonAvatar name={name} avatar={person.avatar} online={Boolean(status?.online)} className="size-11" />
                  <span className="flex min-w-0 flex-1 items-center gap-2 border-b border-foreground/10 py-3 group-last/row:border-0">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        @{person.username}
                        {status && (
                          <span className={status.online ? "font-medium text-ios-green" : undefined}>
                            {" · "}
                            {status.text}
                          </span>
                        )}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" weight="bold" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Support chat as a glass sheet. Everyone writes to the support account; the support account
 * sees an inbox (plus who is online) and answers each person. Refreshes every few seconds
 * while open. `onRead` lets the badge in the profile menu refresh right after reading.
 */
function SupportSheet({ open, onOpenChange, agent, onRead }) {
  const { user, logout } = useAuth();
  const logoutRef = useRef(logout);
  logoutRef.current = logout;
  const unauthorized = () => logoutRef.current();

  const [selected, setSelected] = useState(null);
  const [picking, setPicking] = useState(false);
  const [conversations, setConversations] = useState(null);
  const [people, setPeople] = useState([]);
  const [presence, setPresence] = useState({});
  const inset = useKeyboardInset(open);

  useEffect(() => {
    if (!open) {
      setSelected(null);
      setPicking(false);
    }
  }, [open]);

  // Support only: inbox, who is online, and the people (for photos) once.
  const inboxActive = open && agent && !selected && !picking;
  usePolling(
    async () => {
      try {
        setConversations(await listSupportConversations(unauthorized));
      } catch {
        setConversations((current) => current ?? []);
      }
    },
    INBOX_POLL_MS,
    inboxActive
  );
  usePolling(
    async () => {
      try {
        const list = await getPresence(unauthorized);
        setPresence(Object.fromEntries(list.map((item) => [item.userId, item])));
      } catch {
        // Presence is a nicety; the chat works without it.
      }
    },
    PRESENCE_POLL_MS,
    open && agent
  );
  useEffect(() => {
    if (!open || !agent || people.length) return;
    listUsers(unauthorized)
      .then(setPeople)
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, agent]);

  const myApi = {
    list: (after, before) => listMySupportMessages(after, unauthorized, before),
    send: (body) => sendSupportMessage(body, unauthorized),
    markRead: () => markMySupportRead(unauthorized),
  };
  const withApi = (userId) => ({
    list: (after, before) => listSupportMessagesWith(userId, after, unauthorized, before),
    send: (body) => replyToSupportConversation(userId, body, unauthorized),
    markRead: () => markSupportConversationRead(userId, unauthorized),
  });

  const selectedPerson = selected ? people.find((person) => person.id === selected.userId) : null;
  const selectedStatus = selected ? presenceLabel(presence[selected.userId]) : null;
  const unreadTotal = (conversations ?? []).reduce((sum, item) => sum + item.unread, 0);

  const sheetStyle = inset
    ? { bottom: inset, height: `min(88dvh, calc(100dvh - ${inset}px - 1rem))`, maxHeight: "none" }
    : undefined;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent presentation="card" className="h-[88dvh] gap-0 overflow-hidden pb-0" style={sheetStyle}>
        <header className="flex shrink-0 items-center gap-3 px-4 pt-2 pb-3 pr-14">
          {agent && picking && !selected ? (
            <>
              <button
                type="button"
                onClick={() => setPicking(false)}
                aria-label="Volver a las conversaciones"
                className="-ml-1 flex size-9 shrink-0 items-center justify-center rounded-full text-primary outline-none transition-transform active:scale-90 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronLeft className="size-6" weight="bold" />
              </button>
              <div className="min-w-0">
                <SheetTitle className="text-base font-semibold">Nuevo mensaje</SheetTitle>
                <SheetDescription className="truncate text-xs">Elige a quién escribirle</SheetDescription>
              </div>
            </>
          ) : agent && selected ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  onRead?.();
                }}
                aria-label="Volver a las conversaciones"
                className="-ml-1 flex size-9 shrink-0 items-center justify-center rounded-full text-primary outline-none transition-transform active:scale-90 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronLeft className="size-6" weight="bold" />
              </button>
              <PersonAvatar
                name={selected.name}
                avatar={selectedPerson?.avatar}
                online={Boolean(selectedStatus?.online)}
                className="size-10"
              />
              <div className="min-w-0">
                <SheetTitle className="truncate text-base font-semibold">{selected.name}</SheetTitle>
                <SheetDescription className={cn("truncate text-xs", selectedStatus?.online && "text-ios-green")}>
                  {selectedStatus?.text ?? `@${selected.username}`}
                </SheetDescription>
              </div>
            </>
          ) : (
            <>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
                <ChatDots className="size-5" weight="fill" />
              </span>
              <div className="min-w-0">
                <SheetTitle className="text-base font-semibold">Soporte</SheetTitle>
                <SheetDescription className="truncate text-xs">
                  {agent
                    ? unreadTotal > 0
                      ? `${unreadTotal} ${unreadTotal === 1 ? "mensaje sin leer" : "mensajes sin leer"}`
                      : "Mensajes de tu equipo"
                    : "Escríbenos y te respondemos aquí"}
                </SheetDescription>
              </div>
            </>
          )}
        </header>

        {agent ? (
          selected ? (
            <Thread
              key={selected.userId}
              api={withApi(selected.userId)}
              incomingFromSupport={false}
              onRead={onRead}
              emptyText={`Aún no hay mensajes con ${selected.name}. Escríbele para empezar.`}
            />
          ) : (
            picking ? (
              <PeoplePicker
                people={people}
                presence={presence}
                myId={user?.id}
                onPick={(person) => {
                  setPicking(false);
                  setSelected(person);
                }}
              />
            ) : (
              <Inbox
                conversations={conversations}
                people={people}
                presence={presence}
                myId={user?.id}
                onOpen={setSelected}
                onNew={() => setPicking(true)}
              />
            )
          )
        ) : (
          <Thread
            api={myApi}
            incomingFromSupport
            onRead={onRead}
            emptyText="Cuéntanos qué pasó o qué necesitas. Te responderemos por aquí."
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

export default SupportSheet;
