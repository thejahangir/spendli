"use client";

import { useCallback, useState, type FormEvent } from "react";
import { BellRing, EyeOff, Trash2 } from "lucide-react";
import {
  Loaded,
  Nothing,
  Pager,
  Panel,
  TableHead,
  cellClass,
  useLoad,
} from "@/components/admin/parts";
import { ErrorNote, Pill, useSaving } from "@/components/budgets/parts";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  announce,
  deleteAnnouncement,
  getAnnouncements,
  getRecord,
  momentOf,
  sendToPhonesAgain,
  stopAnnouncement,
  type SentAlert,
} from "@/lib/admin";

const DAYS = [
  { value: 1, label: "1 day" },
  { value: 3, label: "3 days" },
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
];

const ALERT_PROBLEMS = {
  "no-keys":
    "the alert keys are missing in the Vercel settings (VAPID_PRIVATE_KEY).",
  "no-sql": "020_announcement_alerts.sql has not been run in Supabase yet.",
  "not-read": "the list of phones could not be read. Please try again later.",
};

/** What happened, and whether phones really got it */
function PhoneResult({ result }: { result: SentAlert }) {
  const { sent = 0, phones = 0, problem } = result;
  if (problem || !phones || !sent) {
    return (
      <ErrorNote
        text={`It is shown in the app, but not on phones: ${
          problem
            ? ALERT_PROBLEMS[problem]
            : phones
              ? `none of the ${phones} phones took it.`
              : "no phone has alerts on yet. People turn them on in My Profile."
        }`}
      />
    );
  }
  return (
    <p role="status" className="text-sm font-medium text-[#008000]">
      Sent to {sent} of {phones} {phones === 1 ? "phone" : "phones"}. It is also
      shown in the app.
    </p>
  );
}

/** Only a picture. Its name shows when the mouse is on it. */
function IconButton({
  label,
  className = "",
  ...props
}: ButtonProps & { label: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      aria-label={label}
      title={label}
      className={`h-10 w-10 p-0 ${className}`}
      {...props}
    />
  );
}

export function AnnouncementsPage() {
  const from = useLoad(getAnnouncements);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [days, setDays] = useState(3);
  // Asked once more, because everyone will see it
  const [checking, setChecking] = useState(false);
  const { saving, error, setError, save } = useSaving();
  const stopping = useSaving();
  const [done, setDone] = useState<SentAlert | null>(null);
  const again = useSaving();
  const deleting = useSaving();
  // The message that is about to be deleted, asked once more
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [sentAgain, setSentAgain] = useState<SentAlert | null>(null);

  const changed = () => {
    setChecking(false);
    setError(null);
    setDone(null);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setError("Please write a title and a message.");
      return;
    }
    if (!checking) {
      setChecking(true);
      return;
    }
    let result: SentAlert = {};
    const isShown = await save(async () => {
      result = await announce(title, body, days);
    });
    if (isShown) {
      setDone(result);
      setTitle("");
      setBody("");
      from.reload();
    }
    setChecking(false);
  }

  return (
    <div className="space-y-5">
      <Panel
        title="New message"
        detail="Shown at the top of the app to everyone who is in a family. It also goes to every phone that has alerts on, even when Spendli is closed."
      >
        <form noValidate onSubmit={submit} className="max-w-2xl space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="news-title">Title</Label>
            <Input
              id="news-title"
              maxLength={80}
              autoComplete="off"
              placeholder="Spendli will be closed tonight"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                changed();
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="news-body">Message</Label>
            <textarea
              id="news-body"
              maxLength={400}
              rows={3}
              placeholder="We are making it better from 11 pm to 12 am."
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                changed();
              }}
              className="w-full rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#000000] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Show it for</Label>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d) => (
                <Pill
                  key={d.value}
                  active={days === d.value}
                  onClick={() => setDays(d.value)}
                >
                  {d.label}
                </Pill>
              ))}
            </div>
          </div>
          {checking && (
            <p role="status" className="rounded-xl bg-[#F8F9FA] p-3 text-sm">
              Every user will see this, and phones with alerts on will ring.
              Please read it once more, then click &ldquo;Yes, show it&rdquo;.
            </p>
          )}
          {done && <PhoneResult result={done} />}
          <ErrorNote text={error} />
          <Button type="submit" disabled={saving}>
            {saving
              ? "Sending..."
              : checking
                ? "Yes, show it"
                : "Show to everyone"}
          </Button>
        </form>
      </Panel>

      <ErrorNote text={stopping.error ?? again.error ?? deleting.error} />
      {again.saving && (
        <p role="status" className="text-sm">
          Sending to phones...
        </p>
      )}
      {sentAgain && <PhoneResult result={sentAgain} />}
      <Loaded from={from}>
        {(list) => (
          <Panel title="Messages so far">
            {list.length === 0 ? (
              <Nothing text="No messages yet." />
            ) : (
              <ul className="divide-y divide-[#E6EAF0]">
                {list.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-start gap-4 py-4 first:pt-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium">
                        {a.title}
                      </p>
                      <p className="mt-0.5 whitespace-pre-line break-words text-sm">
                        {a.body}
                      </p>
                      <p className="mt-1 text-xs text-[#000000]/75">
                        {momentOf(a.starts_at)} to {momentOf(a.ends_at)}
                      </p>
                    </div>
                    {deleteId === a.id ? (
                      <div
                        role="group"
                        aria-label="Delete this message?"
                        className="flex shrink-0 flex-wrap items-center justify-end gap-2"
                      >
                        <span className="text-sm">Delete it for everyone?</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={deleting.saving}
                          onClick={async () => {
                            if (
                              await deleting.save(() =>
                                deleteAnnouncement(a.id)
                              )
                            )
                              from.reload();
                            setDeleteId(null);
                          }}
                        >
                          {deleting.saving ? "Deleting..." : "Yes, delete"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={deleting.saving}
                          onClick={() => setDeleteId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <div className="flex shrink-0 items-center gap-2">
                        {Date.parse(a.ends_at) > Date.now() ? (
                          <>
                            <IconButton
                              label="Send to phones again"
                              disabled={again.saving}
                              onClick={async () => {
                                setSentAgain(null);
                                await again.save(async () =>
                                  setSentAgain(await sendToPhonesAgain(a.id))
                                );
                              }}
                            >
                              <BellRing />
                            </IconButton>
                            <IconButton
                              label="Stop showing"
                              disabled={stopping.saving}
                              onClick={async () => {
                                if (
                                  await stopping.save(() =>
                                    stopAnnouncement(a.id)
                                  )
                                )
                                  from.reload();
                              }}
                            >
                              <EyeOff />
                            </IconButton>
                          </>
                        ) : (
                          <span className="px-2 text-xs text-[#000000]/75">
                            Ended
                          </span>
                        )}
                        <IconButton
                          label="Delete"
                          onClick={() => {
                            deleting.setError(null);
                            setDeleteId(a.id);
                          }}
                          className="text-[#c00c0c]"
                        >
                          <Trash2 />
                        </IconButton>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </Loaded>
    </div>
  );
}

const ACTIONS: Record<string, string> = {
  open: "Opened the admin area",
  download: "Downloaded the user list",
  block: "Blocked a login",
  unblock: "Allowed a login again",
  password_email: "Asked for a password email",
  announce: "Showed a message to everyone",
  announce_stop: "Stopped a message",
  announce_delete: "Deleted a message",
};

export function RecordPage() {
  const [page, setPage] = useState(0);
  const from = useLoad(useCallback(() => getRecord(page), [page]));
  return (
    <Loaded from={from}>
      {(list) => (
        <Panel
          title="What admins did"
          detail="Written down by itself. Nobody can change or delete it here."
        >
          {list.rows.length === 0 ? (
            <Nothing text="Nothing yet." />
          ) : (
            <table className="w-full text-sm">
              <TableHead names={["When", "Admin", "What", "Details"]} />
              <tbody className="divide-y divide-[#E6EAF0]">
                {list.rows.map((r) => (
                  <tr key={r.id}>
                    <td className={`${cellClass} whitespace-nowrap`}>
                      {momentOf(r.at)}
                    </td>
                    <td className={cellClass}>{r.admin_email}</td>
                    <td className={cellClass}>
                      {ACTIONS[r.action] ?? r.action}
                    </td>
                    <td className={`${cellClass} break-words`}>{r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Pager page={page} total={list.total} onPage={setPage} />
        </Panel>
      )}
    </Loaded>
  );
}
