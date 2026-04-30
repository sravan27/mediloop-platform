/**
 * Web implementation of signature + stamp (parity with mobile design), persisting to R2 via professional-assets API.
 * Not imported from src/components/mobile — that folder is reference-only for RN.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PenLine, Stamp, Save, Trash2, Download, Loader2 } from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import { useSetRecoilState } from "recoil";
import { authState, type AuthState } from "@/store/auth/atoms";
import { refreshV2SessionAfterProfessionalAsset } from "@/hooks/auth/refreshV2SessionAfterProfessionalAsset";
import { uploadProfessionalAssetApi } from "@/services/professionalAssetsApi";
import { UserRole } from "@/types/role";
import {
  doctorLogoUrlState,
  doctorSignatureUrlState,
  pharmacistStampUrlState,
  pharmacistSignatureUrlState,
} from "@/store/images/atoms";
import { useRecoilState } from "recoil";
import { useAuth } from "@/hooks/auth/useAuth";
import { cn } from "@/lib/utils";

type StampShape = "circular" | "rectangular";

export interface SignatureStampWebPanelProps {
  userRole: UserRole.Doctor | UserRole.Pharmacist;
}

function canvasToPngFile(
  canvas: HTMLCanvasElement,
  filename: string,
): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Could not export image"));
          return;
        }
        resolve(new File([blob], filename, { type: "image/png" }));
      },
      "image/png",
      1,
    );
  });
}

function renderStampPreviewToCanvas(
  shape: StampShape,
  info: { name: string; professionalId: string; address: string; date: string },
): HTMLCanvasElement {
  const w = shape === "circular" ? 320 : 360;
  const h = shape === "circular" ? 320 : 200;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  const teal = "rgb(20, 184, 166)";
  const cyan = "rgb(6, 182, 212)";
  const gray = "rgb(107, 114, 128)";
  ctx.strokeStyle = teal;
  ctx.lineWidth = 3;
  if (shape === "circular") {
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 6, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeRect(6, 6, w - 12, h - 12);
  }
  ctx.fillStyle = teal;
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(info.name, w / 2, shape === "circular" ? 120 : 48);
  ctx.fillStyle = gray;
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillText(`ID: ${info.professionalId}`, w / 2, shape === "circular" ? 148 : 72);
  if (shape === "rectangular") {
    const addr = info.address.length > 48 ? info.address.slice(0, 45) + "…" : info.address;
    ctx.fillText(addr, w / 2, 96);
  }
  ctx.fillStyle = cyan;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText(info.date, w / 2, shape === "circular" ? 200 : 160);
  if (shape === "circular") {
    ctx.fillStyle = teal;
    ctx.font = "600 9px system-ui, sans-serif";
    ctx.fillText("MEDILOOP", w / 2, 36);
    ctx.fillText("CERTIFIED PRACTITIONER", w / 2, h - 28);
  }
  return canvas;
}

const SignatureStampWebPanel: React.FC<SignatureStampWebPanelProps> = ({
  userRole,
}) => {
  const { profile } = useAuth();
  const setAuth = useSetRecoilState(authState);
  const isDoctor = userRole === UserRole.Doctor;
  const [stampUrl, setStampUrl] = useRecoilState(
    isDoctor ? doctorLogoUrlState : pharmacistStampUrlState,
  );
  const [sigUrl, setSigUrl] = useRecoilState(
    isDoctor ? doctorSignatureUrlState : pharmacistSignatureUrlState,
  );
  const [activeTab, setActiveTab] = useState<"signature" | "stamp">("signature");
  const [signatureExists, setSignatureExists] = useState(false);
  const [stampShape, setStampShape] = useState<StampShape>("circular");
  const [busy, setBusy] = useState<string | null>(null);
  const signatureCanvasRef = useRef<HTMLCanvasElement>(null);
  const signaturePadContainerRef = useRef<HTMLDivElement>(null);
  const signatureContextRef = useRef<CanvasRenderingContext2D | null>(null);
  /** Sync flag so the first pointer move after mousedown is not ignored (setState is async). */
  const isDrawingRef = useRef(false);
  const [doctorInfo, setDoctorInfo] = useState({
    name: "",
    professionalId: "",
    address: "",
    date: new Date().toLocaleDateString("en-GB"),
  });

  /** Map pointer to canvas bitmap coords. Border must not be on the canvas (use a wrapper) or coords skew. */
  const getCanvasPoint = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
      const canvas = signatureCanvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      if ("touches" in e) {
        const t =
          e.touches[0] ??
          e.changedTouches[0] ??
          null;
        if (!t) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        const xCss = t.clientX - rect.left;
        const yCss = t.clientY - rect.top;
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        return { x: xCss * scaleX, y: yCss * scaleY };
      }
      const me = e as React.MouseEvent<HTMLCanvasElement>;
      const ox = (me.nativeEvent as MouseEvent & { offsetX: number; offsetY: number })
        .offsetX;
      const oy = (me.nativeEvent as MouseEvent & { offsetX: number; offsetY: number })
        .offsetY;
      const w = canvas.clientWidth || canvas.getBoundingClientRect().width;
      const h = canvas.clientHeight || canvas.getBoundingClientRect().height;
      if (w > 0 && h > 0) {
        return { x: (ox * canvas.width) / w, y: (oy * canvas.height) / h };
      }
      return { x: 0, y: 0 };
    },
    [],
  );

  useEffect(() => {
    setDoctorInfo((prev) => ({
      ...prev,
      name: profile?.full_name || prev.name || "Your name",
      address:
        [profile?.address, profile?.city].filter(Boolean).join(", ") ||
        prev.address ||
        "",
    }));
  }, [profile?.full_name, profile?.address, profile?.city]);

  useEffect(() => {
    if (!profile) return;
    if (isDoctor) {
      if (profile.doctor_logo_url) setStampUrl(profile.doctor_logo_url);
      if (profile.doctor_signature_url) setSigUrl(profile.doctor_signature_url);
    } else {
      if (profile.pharmacist_stamp_url) setStampUrl(profile.pharmacist_stamp_url);
      if (profile.pharmacist_signature_url) setSigUrl(profile.pharmacist_signature_url);
    }
  }, [
    isDoctor,
    profile,
    setStampUrl,
    setSigUrl,
  ]);

  /** Full-width pad: size bitmap from container, init 2D context (ref only — never setState for context). */
  useLayoutEffect(() => {
    if (activeTab !== "signature") return;
    const canvas = signatureCanvasRef.current;
    const wrap = signaturePadContainerRef.current;
    if (!canvas || !wrap) return;

    const sizeCanvas = () => {
      const raw = wrap.clientWidth;
      if (raw < 8) return;
      const w = Math.floor(raw);
      const h = Math.max(200, Math.round(w * 0.42));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      signatureContextRef.current = ctx;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
    };

    sizeCanvas();
    const ro = new ResizeObserver(() => {
      sizeCanvas();
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [activeTab]);

  const afterUpload = useCallback(
    (setter: (v: AuthState | ((p: AuthState) => AuthState)) => void) => {
      refreshV2SessionAfterProfessionalAsset(setter);
    },
    [],
  );

  const startDrawing = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
  ) => {
    if ("touches" in e) e.preventDefault();
    const ctx = signatureContextRef.current;
    if (!ctx) return;
    isDrawingRef.current = true;
    const { x, y } = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
  ) => {
    if (!isDrawingRef.current) return;
    if ("touches" in e) e.preventDefault();
    const ctx = signatureContextRef.current;
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const stopDrawing = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    setSignatureExists(true);
  };

  const clearSignature = () => {
    if (!signatureCanvasRef.current) return;
    const canvas = signatureCanvasRef.current;
    const ctx = signatureContextRef.current;
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setSignatureExists(false);
  };

  const saveSignature = () => {
    if (!signatureCanvasRef.current) return;
    setBusy("sig");
    void (async () => {
      try {
        const f = await canvasToPngFile(
          signatureCanvasRef.current!,
          "signature.png",
        );
        const { url } = await uploadProfessionalAssetApi("signature", f);
        setSigUrl(url);
        afterUpload(setAuth);
        toast({ title: "Saved", description: "Your signature was updated." });
        setSignatureExists(false);
      } catch (err) {
        toast({
          variant: "destructive",
          title: "Upload failed",
          description: err instanceof Error ? err.message : "Try again",
        });
      } finally {
        setBusy(null);
      }
    })();
  };

  const downloadSignature = () => {
    if (!signatureCanvasRef.current) return;
    const dataUrl = signatureCanvasRef.current.toDataURL("image/png");
    const link = document.createElement("a");
    link.download = "signature.png";
    link.href = dataUrl;
    link.click();
  };

  const saveStamp = () => {
    setBusy("stamp");
    void (async () => {
      try {
        const c = renderStampPreviewToCanvas(stampShape, doctorInfo);
        const f = await canvasToPngFile(c, "stamp.png");
        const { url } = await uploadProfessionalAssetApi("stamp", f);
        setStampUrl(url);
        afterUpload(setAuth);
        toast({ title: "Saved", description: "Your stamp was updated." });
      } catch (err) {
        toast({
          variant: "destructive",
          title: "Upload failed",
          description: err instanceof Error ? err.message : "Try again",
        });
      } finally {
        setBusy(null);
      }
    })();
  };

  const roleLabel = isDoctor ? "doctor" : "pharmacist";

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Draw your signature and configure your {roleLabel} stamp. These are
        stored securely and used on prescriptions and documents.
      </p>
      {signatureExists && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
          You have unsaved changes on the signature pad. Save to update what is
          stored for prescriptions.
        </p>
      )}

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "signature" | "stamp")}
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="signature" className="gap-2">
            <PenLine className="h-4 w-4" />
            Signature
          </TabsTrigger>
          <TabsTrigger value="stamp" className="gap-2">
            <Stamp className="h-4 w-4" />
            Stamp
          </TabsTrigger>
        </TabsList>

        <TabsContent value="signature" className="mt-4 w-full">
          <div className="w-full rounded-xl border bg-card p-4 shadow-sm box-border">
            <Label className="mb-3 block">Draw your signature below</Label>
            <div
              ref={signaturePadContainerRef}
              className="w-full rounded-lg border-2 border-dashed border-border bg-white p-0 overflow-hidden"
            >
              <canvas
                ref={signatureCanvasRef}
                className="block w-full h-auto min-h-[200px] cursor-crosshair touch-none [touch-action:none]"
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearSignature}
                disabled={!!busy}
              >
                <Trash2 className="h-4 w-4 mr-1" />
                Clear
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={saveSignature}
                disabled={!signatureExists || !!busy}
              >
                {busy === "sig" ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1" />
                ) : (
                  <Save className="h-4 w-4 mr-1" />
                )}
                Save
              </Button>
            </div>
            {sigUrl && (
              <p className="text-xs text-muted-foreground mt-2">
                Current file on file: a new save replaces it.
              </p>
            )}
          </div>
          {signatureExists && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={downloadSignature}
            >
              <Download className="h-4 w-4 mr-2" />
              Download copy
            </Button>
          )}
        </TabsContent>

        <TabsContent value="stamp" className="mt-4 w-full space-y-4">
          <div className="grid grid-cols-2 gap-3 w-full max-w-2xl">
            <button
              type="button"
              onClick={() => setStampShape("circular")}
              className={cn(
                "rounded-xl border-2 p-3 text-left transition",
                stampShape === "circular"
                  ? "border-teal-500 bg-teal-50"
                  : "border-transparent bg-muted/40",
              )}
            >
              <div className="mx-auto mb-1 flex h-16 w-16 items-center justify-center rounded-full border-4 border-teal-500">
                <Stamp className="h-6 w-6 text-teal-600" />
              </div>
              <p className="text-sm font-medium text-center">Circular</p>
            </button>
            <button
              type="button"
              onClick={() => setStampShape("rectangular")}
              className={cn(
                "rounded-xl border-2 p-3 text-left transition",
                stampShape === "rectangular"
                  ? "border-teal-500 bg-teal-50"
                  : "border-transparent bg-muted/40",
              )}
            >
              <div className="mx-auto mb-1 flex h-12 w-24 items-center justify-center rounded-lg border-4 border-teal-500">
                <Stamp className="h-6 w-6 text-teal-600" />
              </div>
              <p className="text-sm font-medium text-center">Rectangular</p>
            </button>
          </div>

          <div className="rounded-xl border p-4 space-y-3 max-w-lg">
            <h3 className="font-semibold">Stamp information</h3>
            <div>
              <Label>Displayed name</Label>
              <Input
                value={doctorInfo.name}
                onChange={(e) =>
                  setDoctorInfo((d) => ({ ...d, name: e.target.value }))
                }
                className="mt-1"
              />
            </div>
            <div>
              <Label>Professional ID</Label>
              <Input
                value={doctorInfo.professionalId}
                onChange={(e) =>
                  setDoctorInfo((d) => ({ ...d, professionalId: e.target.value }))
                }
                className="mt-1"
                placeholder="e.g. license or national ID"
              />
            </div>
            <div>
              <Label>Practice address</Label>
              <Input
                value={doctorInfo.address}
                onChange={(e) =>
                  setDoctorInfo((d) => ({ ...d, address: e.target.value }))
                }
                className="mt-1"
              />
            </div>
          </div>

          <div className="rounded-xl border p-4">
            <h3 className="mb-3 text-center text-sm font-semibold">Preview</h3>
            <div className="flex justify-center">
              <div
                className="relative flex items-center justify-center p-6"
                style={{
                  width: stampShape === "circular" ? 280 : 320,
                  height: stampShape === "circular" ? 280 : 180,
                  border: "3px solid rgb(20, 184, 166)",
                  borderRadius: stampShape === "circular" ? "50%" : 12,
                  background: "rgba(20, 184, 166, 0.03)",
                }}
              >
                <div className="text-center text-sm">
                  <p
                    className="font-bold mb-1"
                    style={{ color: "rgb(20, 184, 166)" }}
                  >
                    {doctorInfo.name || "—"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    ID: {doctorInfo.professionalId || "—"}
                  </p>
                  {stampShape === "rectangular" && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {doctorInfo.address}
                    </p>
                  )}
                  <p
                    className="text-xs font-semibold mt-1"
                    style={{ color: "rgb(6, 182, 212)" }}
                  >
                    {doctorInfo.date}
                  </p>
                  {stampShape === "circular" && (
                    <>
                      <div
                        className="absolute top-2 left-1/2 -translate-x-1/2 text-[10px] font-semibold"
                        style={{ color: "rgb(20, 184, 166)" }}
                      >
                        MEDILOOP
                      </div>
                      <div
                        className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] font-semibold"
                        style={{ color: "rgb(20, 184, 166)" }}
                      >
                        CERTIFIED PRACTITIONER
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <Button
            type="button"
            className="w-full max-w-2xl"
            onClick={saveStamp}
            disabled={!!busy}
          >
            {busy === "stamp" ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save stamp
          </Button>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default SignatureStampWebPanel;
