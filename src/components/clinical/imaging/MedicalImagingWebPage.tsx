/**
 * Medical imaging list + upload. Viewer tools align with the mobile MedicalImageryViewer
 * (pan, measure, zoom, rotate, brightness/contrast, fullscreen). No import from /mobile.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Contrast,
  Download,
  Loader2,
  Maximize2,
  Minimize2,
  Move,
  Ruler,
  RotateCw,
  Sun,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  deleteMedicalImagingApi,
  fetchDoctorPatientConnectionsApi,
  fetchMedicalImagingApi,
  uploadMedicalImagingApi,
  type DoctorPatientConnectionRow,
  type MedicalImagingItem,
} from "@/services/clinicalApi";

const STUDY = ["X-Ray", "CT", "MRI", "Ultrasound", "Other"] as const;

type Props =
  | { mode: "patient" }
  | {
    mode: "doctor";
    /** Preselect and load this patient (e.g. from `?patientId=` or Patients route). */
    initialPatientId?: string;
    /** Hide page title; lock patient to initial (Patients → record). */
    embedInPatientRecord?: boolean;
  };

const MedicalImagingWebPage: React.FC<Props> = (props) => {
  const { profile } = useAuth();
  const [items, setItems] = useState<MedicalImagingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [rot, setRot] = useState(0);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [activeTool, setActiveTool] = useState<"pan" | "measure" | null>(null);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  /** Normalized 0–1 in the viewer image box (same space as getBoundingClientRect of transformed inner). */
  const [measurePoints, setMeasurePoints] = useState<{ x: number; y: number }[]>([]);
  const [isFs, setIsFs] = useState(false);
  const viewerRef = useRef<HTMLDivElement>(null);
  const imageBoxRef = useRef<HTMLDivElement>(null);
  const panMovedRef = useRef(false);

  const [active, setActive] = useState<MedicalImagingItem | null>(null);
  const [conns, setConns] = useState<DoctorPatientConnectionRow[]>([]);
  const [patientId, setPatientId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [studyType, setStudyType] = useState<string>(STUDY[0]);
  const [fileBusy, setFileBusy] = useState(false);

  const resetViewer = useCallback(() => {
    setZoom(100);
    setRot(0);
    setBrightness(100);
    setContrast(100);
    setActiveTool(null);
    setPanOffset({ x: 0, y: 0 });
    setMeasurePoints([]);
  }, []);

  useEffect(() => {
    if (props.mode === "doctor") {
      void fetchDoctorPatientConnectionsApi()
        .then((c) => setConns(c.filter((x) => x.status === "accepted")))
        .catch(() => {});
    }
  }, [props.mode]);

  const initialPatientIdForDoctor = props.mode === "doctor"
    ? props.initialPatientId
    : undefined;
  useEffect(() => {
    if (!initialPatientIdForDoctor) return;
    setPatientId(initialPatientIdForDoctor);
  }, [initialPatientIdForDoctor]);

  useEffect(() => {
    const onFs = () => {
      setIsFs(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    panMovedRef.current = false;
  }, [activeTool]);

  useEffect(() => {
    setLoading(true);
    void (async () => {
      try {
        if (props.mode === "doctor" && !patientId) {
          setItems([]);
          setActive(null);
          return;
        }
        const r =
          props.mode === "patient"
            ? await fetchMedicalImagingApi()
            : await fetchMedicalImagingApi(patientId);
        setItems(r);
        setActive((prev) => {
          if (!r.length) return null;
          if (prev && r.some((i) => i.id === prev.id)) return prev;
          return r[0];
        });
        resetViewer();
      } catch (e) {
        toast({
          variant: "destructive",
          title: "Failed to load images",
          description: e instanceof Error ? e.message : "",
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [patientId, props.mode, profile?.id, resetViewer]);

  const onUpload: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !f.type.startsWith("image/")) {
      toast({ variant: "destructive", title: "Select an image file" });
      return;
    }
    const pid = props.mode === "patient" ? profile?.id : patientId;
    if (!pid) {
      toast({ variant: "destructive", title: "Select a patient" });
      return;
    }
    setFileBusy(true);
    void (async () => {
      try {
        const it = await uploadMedicalImagingApi({
          patient_id: pid,
          file: f,
          title: title || f.name,
          study_type: studyType,
        });
        setItems((prev) => [it, ...prev]);
        setActive(it);
        resetViewer();
        toast({ title: "Uploaded" });
      } catch (err) {
        toast({
          variant: "destructive",
          title: "Upload failed",
          description: err instanceof Error ? err.message : "",
        });
      } finally {
        setFileBusy(false);
      }
    })();
  };

  const onDelete = (id: string) => {
    void (async () => {
      try {
        await deleteMedicalImagingApi(id);
        setItems((prev) => prev.filter((i) => i.id !== id));
        setActive((cur) => (cur?.id === id ? null : cur));
        resetViewer();
        toast({ title: "Removed" });
      } catch (e) {
        toast({
          variant: "destructive",
          title: "Delete failed",
          description: e instanceof Error ? e.message : "",
        });
      }
    })();
  };

  const handlePanStart = (e: React.MouseEvent) => {
    if (activeTool !== "pan") return;
    e.preventDefault();
    panMovedRef.current = false;
    setIsPanning(true);
    setPanStart({ x: e.clientX, y: e.clientY });
  };

  const handlePanMove = (e: React.MouseEvent) => {
    if (!isPanning || activeTool !== "pan") return;
    e.preventDefault();
    const dx = e.clientX - panStart.x;
    const dy = e.clientY - panStart.y;
    if (Math.hypot(dx, dy) > 2) panMovedRef.current = true;
    setPanOffset((p) => ({ x: p.x + dx, y: p.y + dy }));
    setPanStart({ x: e.clientX, y: e.clientY });
  };

  const handlePanEnd = () => {
    setIsPanning(false);
  };

  const handleMeasureClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool !== "measure") return;
    if (panMovedRef.current) {
      panMovedRef.current = false;
      return;
    }
    const el = imageBoxRef.current;
    if (!el) return;
    e.preventDefault();
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setMeasurePoints((prev) => [...prev, { x, y }]);
  };

  const toggleFullscreen = () => {
    const el = viewerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  const previewUrl = active?.url;

  const measureDistancePx = useMemo(() => {
    if (measurePoints.length < 2) return null;
    const a = measurePoints[0];
    const b = measurePoints[measurePoints.length - 1];
    const el = imageBoxRef.current;
    if (!el) return null;
    const { width: w, height: h } = el.getBoundingClientRect();
    if (w < 1 || h < 1) return null;
    return Math.round(Math.hypot((b.x - a.x) * w, (b.y - a.y) * h));
  }, [measurePoints, zoom, rot, previewUrl]);

  const canDelete =
    active &&
    (props.mode === "patient" ||
      active.created_by_user_id === profile?.id);

  const embedInPatientRecord =
    props.mode === "doctor" && Boolean(props.embedInPatientRecord);
  const patientLabel = conns.find((c) => c.patient_id === patientId)?.patient
    ?.full_name;

  return (
    <div className="space-y-6 max-w-5xl">
      {!embedInPatientRecord && (
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Medical imaging</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Store imaging studies (PNG/JPEG/WebP) against the patient record. This is
            not a DICOM PACS; use hospital systems for full diagnostic workups.
          </p>
        </div>
      )}

      {props.mode === "doctor" && (
        <div className="max-w-md space-y-2">
          {embedInPatientRecord ? (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">
                {patientLabel || "…"}
              </span>
              {" — "}
              imaging on this patient record
            </p>
          ) : (
            <>
              <Label>Patient</Label>
              <Select
                value={patientId || undefined}
                onValueChange={setPatientId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select connected patient" />
                </SelectTrigger>
                <SelectContent>
                  {conns.length === 0 && (
                    <div className="px-2 py-1.5 text-sm text-muted-foreground">
                      No patients
                    </div>
                  )}
                  {conns.map((c) => (
                    <SelectItem key={c.patient_id} value={c.patient_id}>
                      {c.patient?.full_name || c.patient_id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}
        </div>
      )}

      {(props.mode === "patient" || patientId) && (
        <div className="grid md:grid-cols-2 gap-6">
          <Card>
            <CardContent className="pt-6 space-y-3">
              <div className="space-y-1">
                <Label>Title</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Study type</Label>
                <Select value={studyType} onValueChange={setStudyType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STUDY.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <input type="file" accept="image/*" className="hidden" id="im-up" onChange={onUpload} />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={fileBusy}
                  onClick={() => document.getElementById("im-up")?.click()}
                >
                  {fileBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Upload className="h-4 w-4 mr-2" />
                  )}
                  Upload image
                </Button>
              </div>
            </CardContent>
          </Card>
          <div>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No images yet.</p>
            ) : (
              <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {items.map((it) => (
                  <li key={it.id}>
                    <button
                      type="button"
                      className={`w-full text-left rounded border px-2 py-1 text-sm ${
                        active?.id === it.id ? "border-primary bg-primary/5" : ""
                      }`}
                      onClick={() => {
                        setActive(it);
                        resetViewer();
                      }}
                    >
                      {it.title || it.study_type || "Image"} —{" "}
                      {new Date(it.created_at).toLocaleDateString()}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {previewUrl && (
        <Card>
          <CardContent className="pt-4 space-y-3">
            <p className="text-xs text-muted-foreground">
              Pan and measure work like the mobile viewer. Distances are in screen pixels on the
              image (for visual comparison, not mm calibration).
            </p>

            <div className="grid grid-cols-4 sm:grid-cols-4 gap-2 max-w-xl">
              <Button
                type="button"
                size="sm"
                variant={activeTool === "pan" ? "default" : "outline"}
                className="w-full"
                onClick={() =>
                  setActiveTool((t) => (t === "pan" ? null : "pan"))
                }
                title="Pan / move"
              >
                <Move className="h-4 w-4 mx-auto" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant={activeTool === "measure" ? "default" : "outline"}
                className="w-full"
                onClick={() =>
                  setActiveTool((t) => (t === "measure" ? null : "measure"))
                }
                title="Measure distance"
              >
                <Ruler className="h-4 w-4 mx-auto" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                onClick={() => setRot((r) => (r + 90) % 360)}
                title="Rotate 90°"
              >
                <RotateCw className="h-4 w-4 mx-auto" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                onClick={toggleFullscreen}
                title={isFs ? "Exit fullscreen" : "Fullscreen"}
              >
                {isFs ? (
                  <Minimize2 className="h-4 w-4 mx-auto" />
                ) : (
                  <Maximize2 className="h-4 w-4 mx-auto" />
                )}
              </Button>
            </div>

            {measurePoints.length > 0 && (
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setMeasurePoints([])}
                >
                  Clear measure
                </Button>
              </div>
            )}

            <div className="flex flex-wrap gap-2 items-center">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setZoom((z) => Math.max(50, z - 10))}
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setZoom((z) => Math.min(200, z + 10))}
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
              {canDelete && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => onDelete(active.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
              <a href={previewUrl} download>
                <Button type="button" size="sm" variant="secondary">
                  <Download className="h-4 w-4" />
                </Button>
              </a>
              <Button type="button" size="sm" variant="outline" onClick={resetViewer}>
                Reset all
              </Button>
            </div>

            <div className="space-y-3 max-w-md">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Zoom {zoom}%</span>
                <button
                  type="button"
                  className="underline"
                  onClick={() => setZoom(100)}
                >
                  Reset
                </button>
              </div>
              <Slider
                value={[zoom]}
                min={50}
                max={200}
                step={5}
                onValueChange={([v]) => setZoom(v)}
              />
            </div>
            <div className="space-y-3 max-w-md">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  <Sun className="w-3 h-3 inline mr-1" />
                  Brightness {brightness}%
                </span>
                <button
                  type="button"
                  className="underline"
                  onClick={() => setBrightness(100)}
                >
                  Reset
                </button>
              </div>
              <Slider
                value={[brightness]}
                min={50}
                max={150}
                step={5}
                onValueChange={([v]) => setBrightness(v)}
              />
            </div>
            <div className="space-y-3 max-w-md">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  <Contrast className="w-3 h-3 inline mr-1" />
                  Contrast {contrast}%
                </span>
                <button
                  type="button"
                  className="underline"
                  onClick={() => setContrast(100)}
                >
                  Reset
                </button>
              </div>
              <Slider
                value={[contrast]}
                min={50}
                max={150}
                step={5}
                onValueChange={([v]) => setContrast(v)}
              />
            </div>

            <div
              ref={viewerRef}
              className="rounded-lg border border-border bg-slate-950/5 overflow-auto"
            >
              <div
                className="flex items-center justify-center min-h-[min(60vh,520px)] p-4 sm:p-6"
                style={{
                  transform: `translate(${panOffset.x}px, ${panOffset.y}px)`,
                  transition: isPanning ? "none" : "transform 0.2s ease",
                }}
              >
                <div
                  ref={imageBoxRef}
                  className="relative inline-block max-w-full select-none"
                  style={{
                    transform: `scale(${zoom / 100}) rotate(${rot}deg)`,
                    transformOrigin: "center center",
                    transition: "transform 0.2s ease, filter 0.2s ease",
                    cursor:
                      activeTool === "pan"
                        ? isPanning
                          ? "grabbing"
                          : "grab"
                        : activeTool === "measure"
                        ? "crosshair"
                        : "default",
                  }}
                  onClick={handleMeasureClick}
                  onMouseDown={handlePanStart}
                  onMouseMove={handlePanMove}
                  onMouseUp={handlePanEnd}
                  onMouseLeave={handlePanEnd}
                  role="presentation"
                >
                  <img
                    src={previewUrl}
                    alt=""
                    className="max-w-full max-h-[min(60vh,500px)] w-auto h-auto object-contain block"
                    style={{
                      filter: `brightness(${brightness}%) contrast(${contrast}%)`,
                    }}
                    draggable={false}
                  />
                  {measurePoints.length > 0 && (
                    <div className="absolute inset-0 pointer-events-none">
                      {measurePoints.map((point, idx) => (
                        <div
                          key={idx}
                          className="absolute w-2.5 h-2.5 rounded-full border-2 border-primary bg-background"
                          style={{
                            left: `${point.x * 100}%`,
                            top: `${point.y * 100}%`,
                            transform: "translate(-50%, -50%)",
                          }}
                        />
                      ))}
                      {measurePoints.length >= 2 && measureDistancePx != null && (
                        <div
                          className="absolute text-xs font-semibold px-2 py-0.5 rounded text-primary-foreground bg-primary/90"
                          style={{
                            left: `${
                              ((measurePoints[0].x +
                                measurePoints[measurePoints.length - 1].x) /
                                2) *
                              100
                            }%`,
                            top: `${
                              ((measurePoints[0].y +
                                measurePoints[measurePoints.length - 1].y) /
                                2) *
                              100
                            }%`,
                            transform: "translate(-50%, -60%)",
                          }}
                        >
                          {measureDistancePx}px
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default MedicalImagingWebPage;
