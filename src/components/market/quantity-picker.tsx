"use client";

import { useState } from "react";
import type { PriceBookEntry } from "@/types/database";
import { getMarketQuantities, sameItem } from "@/lib/market-list";
import { formatCurrency } from "@/lib/utils";

interface QuantityPickerProps {
  itemName: string;
  category: string;
  value: string;
  priceBookEntries: PriceBookEntry[];
  onChange: (quantity: string) => void;
}

export function QuantityPicker({
  itemName,
  category,
  value,
  priceBookEntries,
  onChange,
}: QuantityPickerProps) {
  const options = getMarketQuantities(itemName, category);
  const [typed, setTyped] = useState(options.includes(value) ? "" : value);

  const best = priceBookEntries
    .filter((e) => sameItem(e.item_name, itemName))
    .sort((a, b) => Number(a.unit_price) - Number(b.unit_price))[0];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {options.map((quantity) => (
          <button
            key={quantity}
            type="button"
            aria-pressed={value === quantity}
            onClick={() => {
              setTyped("");
              onChange(quantity);
            }}
            className={`min-h-[40px] rounded-full border px-3.5 text-xs font-medium transition-colors ${
              value === quantity
                ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
            }`}
          >
            {quantity}
          </button>
        ))}
        <input
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            onChange(e.target.value.trim() || options[0]);
          }}
          aria-label={`Other quantity for ${itemName}`}
          placeholder="Other"
          maxLength={30}
          className="h-10 w-24 rounded-full border border-[#DFE3E8] bg-[#FFFFFF] px-3.5 text-base text-[#000000] placeholder:text-xs placeholder:text-[#000000]/50 focus:border-[#390099] focus:outline-none sm:text-xs"
        />
      </div>
      {best && (
        <p className="text-xs font-medium text-[#9e0059]">
          Best price so far: {formatCurrency(Number(best.unit_price))} for{" "}
          {best.unit_label}
        </p>
      )}
    </div>
  );
}
