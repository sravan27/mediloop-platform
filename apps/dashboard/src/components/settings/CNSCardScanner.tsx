import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/use-toast";

interface CNSCardScannerProps {
  onClose: () => void;
  onScanComplete: (
    frontImage: string,
    backImage: string,
    cardNumber: string,
  ) => void;
}

/** Absolute URLs for demo placeholder imagery (no Supabase — Slice 7b). */
function demoAssetUrl(relativeFromPublic: string): string {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  const path = relativeFromPublic.startsWith("/")
    ? relativeFromPublic
    : `/${relativeFromPublic}`;
  if (typeof window !== "undefined") {
    return new URL(`${base || ""}${path}`, window.location.origin).href;
  }
  return `${base}${path}`;
}

const CNSCardScanner = ({ onClose, onScanComplete }: CNSCardScannerProps) => {
  const [step, setStep] = useState<"front" | "back">("front");
  const [frontImage, setFrontImage] = useState("");
  const [scanning, setScanning] = useState(false);
  const [imageError, setImageError] = useState(false);

  const frontDemoUrl = useMemo(() => demoAssetUrl("images/mediloop-mark.png"), []);
  const backDemoUrl = useMemo(
    () => demoAssetUrl("images/mediloop-wordmark.png"),
    [],
  );

  const currentPreviewUrl = step === "front" ? frontDemoUrl : backDemoUrl;

  const handleCapture = useCallback(async () => {
    setScanning(true);
    setImageError(false);

    try {
      const currentUrl = step === "front" ? frontDemoUrl : backDemoUrl;

      if (step === "front") {
        setFrontImage(currentUrl);
        setStep("back");
        toast({
          title: "Front side captured",
          description: "Please scan the back side of your CNS card",
        });
      } else {
        const sampleCardNumber = "12345678901";
        onScanComplete(frontImage || frontDemoUrl, currentUrl, sampleCardNumber);
      }
    } catch (error) {
      console.error("Error in handleCapture:", error);
      setImageError(true);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to process image. Please try again.",
      });
    } finally {
      setScanning(false);
    }
  }, [
    step,
    onScanComplete,
    frontImage,
    frontDemoUrl,
    backDemoUrl,
  ]);

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Scan {step === "front" ? "front" : "back"} side of CNS card
          </DialogTitle>
        </DialogHeader>
        <div className="mt-4">
          <div className="relative aspect-[1.586] w-full overflow-hidden rounded-lg border bg-muted">
            {imageError ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Error loading image. Please try again.
              </div>
            ) : (
              <img
                src={currentPreviewUrl}
                alt={`Sample CNS card ${step} side`}
                className="h-full w-full object-contain"
                onError={() => {
                  console.error("Error loading image:", currentPreviewUrl);
                  setImageError(true);
                }}
              />
            )}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleCapture} disabled={scanning}>
              {scanning ? "Processing..." : "Capture"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CNSCardScanner;
