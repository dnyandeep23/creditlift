"use client";
import { Button } from "@astryxdesign/core/Button";
import { Stack } from "@astryxdesign/core/Stack";
import { money, purchaseCategories, type Profile } from "@/lib/domain";
import { NumberField } from "@/components/ui";

type Purchases = NonNullable<Profile["cards"][number]["purchases"]>;
export default function PurchasesEditor({
  items = [],
  onChange,
  today,
}: {
  items?: Purchases;
  onChange: (items: Purchases) => void;
  today: string;
}) {
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  return (
    <section className="purchase-book" aria-label="Purchases">
      <Stack gap={3}>
        <header className="section-top">
          <h4>Purchases{items.length > 0 && " · " + money(total)}</h4>
          <Button
            size="sm"
            label="Add purchase"
            isDisabled={items.length >= 30}
            onClick={() =>
              onChange([
                ...items,
                {
                  id: crypto.randomUUID(),
                  category: "Other",
                  date: today,
                  amount: 0,
                },
              ])
            }
          />
        </header>
        {items.length > 0 && (
          <p>For your records only. Enter the account balance separately.</p>
        )}
        {items.map((item, i) => {
          function patch(change: Partial<Purchases[number]>) {
            onChange(items.map((v, j) => (i === j ? { ...v, ...change } : v)));
          }
          return (
            <fieldset key={item.id} className="purchase-row">
              <legend className="sr-only">Purchase {i + 1}</legend>
              <label className="field">
                <span>Category</span>
                <select
                  value={item.category}
                  onChange={(e) =>
                    patch({ category: e.target.value as typeof item.category })
                  }
                >
                  {purchaseCategories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <NumberField
                label="Amount (₹)"
                value={item.amount}
                onChange={(amount) => patch({ amount })}
              />
              <label className="field">
                <span>Purchase date</span>
                <input
                  type="date"
                  max={today}
                  required
                  value={item.date}
                  onChange={(e) => patch({ date: e.target.value })}
                />
              </label>
              <Button
                size="sm"
                variant="ghost"
                label="Remove purchase"
                onClick={() => onChange(items.filter((_, j) => i !== j))}
              />
            </fieldset>
          );
        })}
      </Stack>
    </section>
  );
}
