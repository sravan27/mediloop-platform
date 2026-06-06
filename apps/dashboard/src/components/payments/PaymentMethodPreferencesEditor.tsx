import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PatientPaymentMethod } from "@/services/paymentMethodsApi";
import { cn } from "@/lib/utils";

type PaymentMethodPreferencesEditorProps = {
  method: PatientPaymentMethod;
  acting?: boolean;
  onSave: (input: {
    nickname?: string | null;
    cardTheme?: "dark" | "light";
  }) => void | Promise<void>;
  compact?: boolean;
};

export function PaymentMethodPreferencesEditor({
  method,
  acting = false,
  onSave,
  compact = false,
}: PaymentMethodPreferencesEditorProps) {
  const [nickname, setNickname] = useState(method.nickname ?? "");
  const [theme, setTheme] = useState<"dark" | "light">(
    method.cardTheme === "light" ? "light" : "dark",
  );

  useEffect(() => {
    setNickname(method.nickname ?? "");
    setTheme(method.cardTheme === "light" ? "light" : "dark");
  }, [method.id, method.nickname, method.cardTheme]);

  const dirty =
    nickname.trim() !== (method.nickname?.trim() ?? "") ||
    theme !== (method.cardTheme === "light" ? "light" : "dark");

  return (
    <div
      className={cn(
        "space-y-3 rounded-lg border border-slate-200/80 bg-slate-50/50 p-3",
        compact && "p-2.5",
      )}
    >
      <div className="space-y-1.5">
        <Label htmlFor={`nickname-${method.id}`} className="text-xs">
          Card nickname
        </Label>
        <Input
          id={`nickname-${method.id}`}
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder='e.g. Personal Card, Business Card'
          maxLength={64}
          disabled={acting}
          className="h-9 bg-white"
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs">Card theme</Label>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={theme === "dark" ? "default" : "outline"}
            disabled={acting}
            onClick={() => setTheme("dark")}
            className="flex-1"
          >
            <Moon className="mr-1.5 h-3.5 w-3.5" />
            Dark
          </Button>
          <Button
            type="button"
            size="sm"
            variant={theme === "light" ? "default" : "outline"}
            disabled={acting}
            onClick={() => setTheme("light")}
            className="flex-1"
          >
            <Sun className="mr-1.5 h-3.5 w-3.5" />
            Light
          </Button>
        </div>
      </div>
      {dirty ? (
        <Button
          type="button"
          size="sm"
          disabled={acting}
          onClick={() =>
            void onSave({
              nickname: nickname.trim() || null,
              cardTheme: theme,
            })
          }
        >
          Save card preferences
        </Button>
      ) : null}
    </div>
  );
}
