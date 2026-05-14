import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchReferralLettersApi, type ReferralLetterRow } from "@/services/clinicalApi";
import { toast } from "@/components/ui/use-toast";

const ReferralLettersPatientList: React.FC = () => {
  const [rows, setRows] = useState<ReferralLetterRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const r = await fetchReferralLettersApi();
        setRows(r);
      } catch (e) {
        toast({
          variant: "destructive",
          title: "Could not load letters",
          description: e instanceof Error ? e.message : "",
        });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No referral letters from your care team yet.
      </p>
    );
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <h2 className="text-2xl font-semibold tracking-tight">Referral letters</h2>
      <p className="text-sm text-muted-foreground">
        Letters your doctor has marked as sent to your record.
      </p>
      {rows.map((r) => (
        <Card key={r.id}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{r.letter_type}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {new Date(r.created_at).toLocaleString()}
            </p>
          </CardHeader>
          <CardContent>
            <div
              className="prose prose-sm max-w-none border rounded-md p-3 bg-muted/20"
              // eslint-disable-next-line react/no-danger
              dangerouslySetInnerHTML={{ __html: r.body_html || "" }}
            />
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default ReferralLettersPatientList;
