import { type SignupSources as Data, HEARD_FROM } from "@forkyou/shared";
import { formatMonthYear } from "@/lib/format";
import { HEARD_FROM_LABELS } from "@/lib/welcome";
import { Card } from "../ui";

/** The newest months shown; older ones stay in the API. */
const MONTHS = 6;

/**
 * Where people heard about ForkYou (ADR 0032): an anonymous count per finished month, rounded
 * down to 5s by the API. `null` is fewer than 5; a missing source is none.
 */
export function SignupSources({ data }: { data: Data | null }) {
  // Oldest on the left, as on every other chart here.
  const months = data?.months.slice(0, MONTHS).reverse() ?? [];
  return (
    <Card aria-labelledby="signup-sources" className="flex flex-col gap-3 px-6 py-5.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2.5 gap-y-1">
        <h2
          id="signup-sources"
          className="font-display text-[22px] font-extrabold tracking-[-0.02em]"
        >
          Where people heard about us
        </h2>
        <span className="text-[13px] text-muted">
          finished months, rounded down to 5s, never tied to an account
        </span>
      </div>
      {data === null ? (
        <p role="alert" className="m-0 text-[15px] text-danger-text">
          The counts didn't load. Try again in a moment.
        </p>
      ) : months.length === 0 ? (
        <p className="m-0 text-[15px] text-muted">No finished months with answers yet.</p>
      ) : (
        <div className="-mx-2 overflow-x-auto px-2">
          <table className="w-full border-collapse text-[15px] tabular-nums">
            <thead>
              <tr className="text-left text-[13px] text-muted">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Source
                </th>
                {months.map((m) => (
                  <th
                    key={m.month}
                    scope="col"
                    className="py-2 pl-4 text-right font-medium whitespace-nowrap"
                  >
                    {formatMonthYear(`${m.month}-01T00:00:00Z`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {HEARD_FROM.map((source) => (
                <tr key={source} className="border-t border-border">
                  <th scope="row" className="py-2 pr-4 text-left font-medium whitespace-nowrap">
                    {HEARD_FROM_LABELS[source]}
                  </th>
                  {months.map((m) => (
                    <td key={m.month} className="py-2 pl-4 text-right">
                      <Count value={m.counts[source]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function Count({ value }: { value: number | null | undefined }) {
  if (value === undefined) {
    return (
      <span className="text-muted">
        <span aria-hidden>–</span>
        <span className="sr-only">none</span>
      </span>
    );
  }
  if (value === null) {
    return (
      <span className="text-muted">
        <span aria-hidden>&lt;5</span>
        <span className="sr-only">fewer than 5</span>
      </span>
    );
  }
  return <span className="font-semibold">{value.toLocaleString("en-GB")}</span>;
}
