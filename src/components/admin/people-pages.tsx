"use client";

import { useCallback, useState } from "react";
import { Ban, Download, KeyRound, Search, Undo2 } from "lucide-react";
import {
  Loaded,
  Nothing,
  Pager,
  Panel,
  TableHead,
  cellClass,
  numberText,
  useLoad,
  useSettled,
} from "@/components/admin/parts";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectMenu } from "@/components/ui/select-menu";
import {
  agoText,
  blockUser,
  countryName,
  dateOf,
  downloadUsers,
  getFamilies,
  getUsers,
  sendPasswordEmail,
  timeText,
  usersFile,
  type AdminUser,
} from "@/lib/admin";
import { getTodayIso } from "@/lib/utils";

const USER_FILTERS = [
  { value: "all", label: "All users" },
  { value: "active", label: "Used it this week" },
  { value: "quiet", label: "Not seen for 30 days" },
  { value: "no_family", label: "Without a family" },
  { value: "no_spend", label: "No spend added yet" },
  { value: "installed", label: "App installed" },
  { value: "blocked", label: "Blocked" },
];
const USER_SORTS = [
  { value: "joined", label: "Newest first" },
  { value: "active", label: "Last active first" },
  { value: "time", label: "Most screen time" },
  { value: "name", label: "Name, A to Z" },
];
const FAMILY_FILTERS = [
  { value: "all", label: "All families" },
  { value: "active", label: "Used it this week" },
  { value: "quiet", label: "Not seen for 30 days" },
  { value: "alone", label: "Only one person" },
];

function SearchBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative min-w-[240px] flex-1">
      <Search
        aria-hidden
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#000000]/60"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pl-10"
      />
    </div>
  );
}

const usedOn = (u: AdminUser) =>
  u.device ? [u.system, u.device].filter(Boolean).join(" ") : "Not known";

export function UsersPage() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("joined");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<AdminUser | null>(null);
  const { saving, error, save } = useSaving("Could not make the file.");
  const find = useSettled(search);
  const from = useLoad(
    useCallback(
      () => getUsers(find, filter, sort, page),
      [find, filter, sort, page]
    )
  );

  const download = () =>
    save(async () => {
      const file = new Blob([usersFile(await downloadUsers())], {
        type: "text/csv;charset=utf-8",
      });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = `spendli-users-${getTodayIso()}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    });

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <SearchBox
          label="Search a name, email or family"
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(0);
          }}
        />
        <div className="w-60">
          <SelectMenu
            ariaLabel="Which users"
            value={filter}
            options={USER_FILTERS}
            onChange={(value) => {
              setFilter(value);
              setPage(0);
            }}
          />
        </div>
        <div className="w-52">
          <SelectMenu
            ariaLabel="Order"
            value={sort}
            options={USER_SORTS}
            onChange={(value) => {
              setSort(value);
              setPage(0);
            }}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={download}
        >
          <Download />
          {saving ? "Making the file..." : "Download all"}
        </Button>
      </Card>
      <ErrorNote text={error} />
      <Loaded from={from}>
        {(list) => (
          <Panel
            title={`${numberText(list.total)} ${list.total === 1 ? "user" : "users"}`}
            detail="Screen time and visits are for the last 30 days. Click a name for help options."
          >
            {list.rows.length === 0 ? (
              <Nothing text="No users found." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <TableHead
                    names={[
                      "User",
                      "Family",
                      "Joined",
                      "Last active",
                      "Screen time",
                      "Visits",
                      "Used on",
                    ]}
                  />
                  <tbody className="divide-y divide-[#E6EAF0]">
                    {list.rows.map((u) => (
                      <tr key={u.id} className="hover:bg-[#F8F9FA]">
                        <td className={cellClass}>
                          <button
                            type="button"
                            onClick={() => setOpen(u)}
                            className="max-w-[260px] text-left"
                          >
                            <span className="block truncate font-medium text-[#390099] hover:underline">
                              {u.name || "No name"}
                            </span>
                            <span className="block truncate text-xs text-[#000000]/75">
                              {u.email}
                            </span>
                          </button>
                          {u.blocked && (
                            <span className="ml-2 inline-block rounded-full bg-[#ff0054]/10 px-2 py-0.5 text-[11px] font-medium text-[#c00c0c]">
                              Blocked
                            </span>
                          )}
                        </td>
                        <td className={`${cellClass} max-w-[180px] truncate`}>
                          {u.family ?? "None"}
                        </td>
                        <td className={`${cellClass} whitespace-nowrap`}>
                          {dateOf(u.joined)}
                        </td>
                        <td className={`${cellClass} whitespace-nowrap`}>
                          {agoText(u.last_active)}
                        </td>
                        <td
                          className={`${cellClass} whitespace-nowrap tabular-nums`}
                        >
                          {timeText(u.seconds)}
                        </td>
                        <td className={`${cellClass} tabular-nums`}>
                          {u.visits}
                        </td>
                        <td className={`${cellClass} whitespace-nowrap`}>
                          {usedOn(u)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pager page={page} total={list.total} onPage={setPage} />
          </Panel>
        )}
      </Loaded>
      {open && (
        <UserDialog
          user={open}
          onClose={() => setOpen(null)}
          onBlocked={(blocked) => {
            setOpen({ ...open, blocked });
            from.reload();
          }}
        />
      )}
    </div>
  );
}

function UserDialog({
  user,
  onClose,
  onBlocked,
}: {
  user: AdminUser;
  onClose: () => void;
  onBlocked: (blocked: boolean) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const { saving, error, save } = useSaving();
  const yes = (value: boolean) => (value ? "Yes" : "No");
  const rows = [
    ["Family", user.family ?? "None"],
    ["Joined", dateOf(user.joined)],
    ["Last active", agoText(user.last_active)],
    ["Screen time, 30 days", timeText(user.seconds)],
    ["Visits, 30 days", String(user.visits)],
    ["Used on", usedOn(user)],
    ["Browser", user.browser ?? "Not known"],
    ["Country", countryName(user.country)],
    ["App installed", yes(user.installed)],
    ["Alerts on", yes(user.alerts)],
    ["Added a first spend", yes(user.has_spend)],
  ];

  async function sendEmail() {
    setDone(null);
    if (await save(() => sendPasswordEmail(user.id))) {
      setDone(`The email is on its way to ${user.email}.`);
    }
  }

  async function setBlocked(block: boolean) {
    setDone(null);
    if (!(await save(() => blockUser(user.id, block)))) return;
    setAsking(false);
    setDone(
      block
        ? "Blocked. They are logged out and cannot log in."
        : "They can log in again."
    );
    onBlocked(block);
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="break-words">
            {user.name || "No name"}
          </DialogTitle>
          <p className="break-all text-sm text-[#000000]/75">{user.email}</p>
        </DialogHeader>
        <dl className="mt-3 divide-y divide-dashed divide-[#919EAB]/25">
          {rows.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-4 py-2 text-sm">
              <dt className="shrink-0 text-[#000000]/75">{name}</dt>
              <dd className="min-w-0 break-words text-right font-medium">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 space-y-3">
          {done && (
            <p role="status" className="text-sm font-medium text-[#008000]">
              {done}
            </p>
          )}
          <ErrorNote text={error} />
          {asking ? (
            <div className="space-y-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-4">
              <p className="text-sm">
                Block {user.name || user.email}? They are logged out and cannot
                log in until you allow it again. Nothing of theirs is deleted.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant="danger"
                  disabled={saving}
                  onClick={() => setBlocked(true)}
                >
                  {saving ? "Blocking..." : "Yes, block"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setAsking(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {/* An account made with a phone number has no email */}
              {user.email.includes("@") && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={sendEmail}
                  className="px-2"
                >
                  <KeyRound />
                  Send password email
                </Button>
              )}
              {user.blocked ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setBlocked(false)}
                >
                  <Undo2 />
                  Allow login again
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setAsking(true)}
                  className="text-[#c00c0c]"
                >
                  <Ban />
                  Block login
                </Button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function FamiliesPage() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const find = useSettled(search);
  const from = useLoad(
    useCallback(() => getFamilies(find, filter, page), [find, filter, page])
  );
  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <SearchBox
          label="Search a family name"
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(0);
          }}
        />
        <div className="w-60">
          <SelectMenu
            ariaLabel="Which families"
            value={filter}
            options={FAMILY_FILTERS}
            onChange={(value) => {
              setFilter(value);
              setPage(0);
            }}
          />
        </div>
      </Card>
      <Loaded from={from}>
        {(list) => (
          <Panel
            title={`${numberText(list.total)} ${
              list.total === 1 ? "family" : "families"
            }`}
            detail="Screen time is for everyone in the family, in the last 30 days."
          >
            {list.rows.length === 0 ? (
              <Nothing text="No families found." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <TableHead
                    names={[
                      "Family",
                      "People",
                      "Started",
                      "Last active",
                      "Screen time",
                      "Added a spend",
                    ]}
                  />
                  <tbody className="divide-y divide-[#E6EAF0]">
                    {list.rows.map((f) => (
                      <tr key={f.id}>
                        <td
                          className={`${cellClass} max-w-[280px] truncate font-medium`}
                        >
                          {f.name}
                        </td>
                        <td className={`${cellClass} tabular-nums`}>
                          {f.members}
                        </td>
                        <td className={cellClass}>{dateOf(f.created)}</td>
                        <td className={cellClass}>{agoText(f.last_active)}</td>
                        <td className={`${cellClass} tabular-nums`}>
                          {timeText(f.seconds)}
                        </td>
                        <td className={cellClass}>
                          {f.has_spend ? "Yes" : "No"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pager page={page} total={list.total} onPage={setPage} />
          </Panel>
        )}
      </Loaded>
    </div>
  );
}
