import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListBooks, useCreatePersonalBook, useCreateCapture, setBookCover, getListBooksQueryKey, getListCapturesQueryKey,
} from "@workspace/api-client-react";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Plus } from "lucide-react";
import { ACCEPT_ATTR, PhotoError, preparePhoto } from "@/lib/photos";
import { Shell, ErrorPanel } from "@/components/shell";
import { CaptureDisclosure } from "@/components/capture/disclosure";

export default function CaptureNew() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const books = useListBooks();
  const createBook = useCreatePersonalBook();
  const createCapture = useCreateCapture();
  const personal = books.data?.filter((b) => b.source === "personal") ?? [];

  const pre = Number(new URLSearchParams(search).get("book"));
  const [choice, setChoice] = useState<number | "new" | null>(Number.isFinite(pre) && pre > 0 ? pre : null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [coverNote, setCoverNote] = useState<string | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const pickCover = async (file: File | undefined) => {
    if (!file) return;
    setCoverNote("Preparing the photo...");
    try { setCover((await preparePhoto(file)).dataUrl); setCoverNote(null); }
    catch (e) { setCoverNote(e instanceof PhotoError ? e.message : "That photo could not be used. Try another."); }
  };
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = "New reading · Medha"; }, []);
  useEffect(() => { if (books.data && choice === null) setChoice(personal.length ? personal[0].id : "new"); }, [books.data, choice, personal]);

  const canGo = !busy && (choice === "new" ? title.trim().length > 0 : typeof choice === "number");

  async function go() {
    if (!canGo) return;
    setBusy(true); setError(null);
    try {
      let bookId = typeof choice === "number" ? choice : 0;
      if (choice === "new") {
        const total = Number(pages);
        const b = await createBook.mutateAsync({ data: { title: title.trim().slice(0, 200), author: author.trim().slice(0, 200), totalPages: pages && total >= 1 ? total : null } });
        bookId = b.id;
        // The cover is a nicety: a failed upload never blocks the session, and it can be added later on the book page.
        if (cover) await setBookCover(b.id, { dataUrl: cover }).catch(() => undefined);
        qc.invalidateQueries({ queryKey: getListBooksQueryKey() });
      }
      const c = await createCapture.mutateAsync({ data: { bookId } });
      qc.invalidateQueries({ queryKey: getListCapturesQueryKey() });
      navigate(`/captures/${c.id}`);
    } catch {
      setError("Could not start the reading. Check your connection and try again.");
      setBusy(false);
    }
  }

  const back = <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid="link-back-shelf"><ArrowLeft className="h-4 w-4" /> Shelf</Link>;

  return (
    <Shell right={back}>
      <header className="rise mt-10">
                <h1 className="font-display mt-2 text-3xl leading-tight">Which book are you reading?</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground" data-testid="text-sequence">
          Photograph the pages you are about to read. Medha gives you some background first, then you read them in the book itself. Come back when you have finished and explain what you understood.
        </p>
      </header>

      {books.isLoading && <div className="mt-8 space-y-2"><div className="skeleton h-14" /><div className="skeleton h-14" /></div>}
      {books.isError && <ErrorPanel message="Your books could not be loaded." onRetry={() => books.refetch()} />}

      {books.data && (
        <div className="rise mt-8 space-y-2" style={{ animationDelay: "80ms" }} role="radiogroup" data-testid="select-book">
          {personal.map((b) => (
            <Choice key={b.id} active={choice === b.id} onClick={() => setChoice(b.id)} testid={`option-book-${b.id}`}>
              <span className="block truncate text-[15px]">{b.title}</span>
              <span className="block truncate text-xs text-muted-foreground">{b.author || "Author not noted"}</span>
            </Choice>
          ))}
          <Choice active={choice === "new"} onClick={() => setChoice("new")} testid="option-book-new">
            <span className="flex items-center gap-2 text-[15px]"><Plus className="h-4 w-4 text-primary" /> A different book</span>
          </Choice>
          {choice === "new" && (
            <div className="fade-in space-y-3 rounded-2xl border border-border bg-card/40 p-4">
              <label className="block">
                <span className="text-xs text-muted-foreground">Title</span>
                <input autoFocus value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} data-testid="input-book-title"
                  placeholder="The book in your hands"
                  className="mt-1.5 w-full rounded-xl border border-border bg-background/60 px-4 py-3 font-display text-lg outline-none focus:border-primary/60" />
              </label>
              <label className="block">
                <span className="text-xs text-muted-foreground">Author <span className="">(optional)</span></span>
                <input value={author} maxLength={200} onChange={(e) => setAuthor(e.target.value)} data-testid="input-book-author"
                  className="mt-1.5 w-full rounded-xl border border-border bg-background/60 px-4 py-3 outline-none focus:border-primary/60" />
              </label>
              <label className="block">
                <span className="text-xs text-muted-foreground">Pages in the book <span>(optional)</span></span>
                <input value={pages} inputMode="numeric" onChange={(e) => setPages(e.target.value.replace(/\D/g, "").slice(0, 5))} data-testid="input-book-pages" placeholder="e.g. 320"
                  className="mt-1.5 w-full rounded-xl border border-border bg-background/60 px-4 py-3 tabular-nums outline-none focus:border-primary/60" />
                <span className="mt-1.5 block text-xs text-muted-foreground">This is how Medha shows how far through the book you are. Leave it empty and Medha looks it up; you can correct it later.</span>
              </label>
              <div>
                <span className="text-xs text-muted-foreground">Cover <span>(optional)</span></span>
                <div className="mt-1.5 flex items-center gap-3">
                  {cover && <img src={cover} alt="Your cover photo" className="h-20 w-14 rounded object-cover" data-testid="img-new-cover" />}
                  <button type="button" onClick={() => coverInput.current?.click()} data-testid="button-new-cover"
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm transition hover:border-primary/60">
                    <ImagePlus className="h-4 w-4" /> {cover ? "Choose another photo" : "Add a photo of the cover"}
                  </button>
                  <input ref={coverInput} type="file" accept={ACCEPT_ATTR} className="hidden" data-testid="input-new-cover"
                    onChange={(e) => { void pickCover(e.target.files?.[0]); e.target.value = ""; }} />
                </div>
                {coverNote && <p className="mt-1.5 text-xs text-muted-foreground" role="status">{coverNote}</p>}
              </div>
            </div>
          )}
        </div>
      )}

      {error && <p className="mt-4 text-sm text-destructive" data-testid="status-create-error">{error}</p>}

      <button onClick={() => void go()} disabled={!canGo} data-testid="button-create-capture"
        className="mt-8 flex w-full items-center justify-between rounded-2xl bg-primary px-5 py-4 text-left text-primary-foreground transition hover:brightness-105 active:scale-[0.98] disabled:opacity-40">
        <span className="font-display text-lg">{busy ? "Opening a fresh page..." : "Add the pages"}</span>
        <ArrowRight className="h-5 w-5" />
      </button>
      <CaptureDisclosure className="mt-6" />
    </Shell>
  );
}

function Choice({ active, onClick, children, testid }: { active: boolean; onClick: () => void; children: React.ReactNode; testid: string }) {
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onClick} data-testid={testid}
      className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${active ? "border-primary/70 bg-primary/10" : "border-border bg-card/40 hover:border-primary/30"}`}>
      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${active ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
        {active && <Check className="h-3 w-3" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}
