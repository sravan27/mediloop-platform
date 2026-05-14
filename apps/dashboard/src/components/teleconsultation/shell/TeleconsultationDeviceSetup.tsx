import React, { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Mic, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  TeleconsultationDeviceSelection,
  TeleconsultationMediaDevice,
} from "@/components/teleconsultation/TeleconsultationJitsiEmbed";
import {
  loadTeleconsultationDevicePreferences,
  saveTeleconsultationDevicePreferences,
} from "./teleconsultationDevicePreferences";

const NO_DEVICE = "__default__";

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

function deviceLabel(device: MediaDeviceInfo | TeleconsultationMediaDevice, fallback: string) {
  return device.label?.trim() || fallback;
}

function toSelectionValue(value: string | undefined): string {
  return value && value.length > 0 ? value : NO_DEVICE;
}

function fromSelectionValue(value: string): string | undefined {
  return value === NO_DEVICE ? undefined : value;
}

interface TeleconsultationDeviceSetupProps {
  onEnter: (selection: TeleconsultationDeviceSelection) => void;
}

const TeleconsultationDeviceSetup: React.FC<TeleconsultationDeviceSetupProps> = ({
  onEnter,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selection, setSelection] = useState<TeleconsultationDeviceSelection>(() =>
    loadTeleconsultationDevicePreferences(),
  );
  const [permissionState, setPermissionState] = useState<"loading" | "ready" | "denied" | "unsupported">("loading");
  const [micLevel, setMicLevel] = useState(0);

  const audioInputs = useMemo(
    () => devices.filter((d) => d.kind === "audioinput"),
    [devices],
  );
  const audioOutputs = useMemo(
    () => devices.filter((d) => d.kind === "audiooutput"),
    [devices],
  );
  const videoInputs = useMemo(
    () => devices.filter((d) => d.kind === "videoinput"),
    [devices],
  );

  useEffect(() => {
    let cancelled = false;

    const stopPreview = () => {
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      audioContextRef.current?.close().catch(() => undefined);
      audioContextRef.current = null;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };

    const refreshDevices = async () => {
      const list = await navigator.mediaDevices.enumerateDevices();
      if (!cancelled) setDevices(list);
    };

    const startPreview = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setPermissionState("unsupported");
        return;
      }
      stopPreview();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: selection.audioInputId
            ? { deviceId: { exact: selection.audioInputId } }
            : true,
          video: selection.videoInputId
            ? { deviceId: { exact: selection.videoInputId } }
            : true,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setPermissionState("ready");
        await refreshDevices();

        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          const AudioContextCtor =
            window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
          if (AudioContextCtor) {
            const ctx = new AudioContextCtor();
            audioContextRef.current = ctx;
            const source = ctx.createMediaStreamSource(new MediaStream([audioTrack]));
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
              analyser.getByteFrequencyData(data);
              const avg = data.reduce((sum, n) => sum + n, 0) / data.length;
              setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
              rafRef.current = window.requestAnimationFrame(tick);
            };
            tick();
          }
        }
      } catch {
        setPermissionState("denied");
        await refreshDevices().catch(() => undefined);
      }
    };

    void startPreview();
    navigator.mediaDevices?.addEventListener?.("devicechange", refreshDevices);
    return () => {
      cancelled = true;
      navigator.mediaDevices?.removeEventListener?.("devicechange", refreshDevices);
      stopPreview();
    };
  }, [selection.audioInputId, selection.videoInputId]);

  const updateSelection = (patch: Partial<TeleconsultationDeviceSelection>) => {
    setSelection((current) => ({ ...current, ...patch }));
  };

  const enter = () => {
    saveTeleconsultationDevicePreferences(selection);
    onEnter(selection);
  };

  return (
    <div className="flex h-full min-h-[420px] flex-col justify-center rounded-[20px] bg-muted/30 p-6">
      <div className="mx-auto grid w-full max-w-5xl gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="overflow-hidden rounded-2xl border bg-neutral-950 shadow-md">
          <div className="flex aspect-video items-center justify-center">
            {permissionState === "ready" ? (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="px-6 text-center text-sm text-neutral-300">
                <Camera className="mx-auto mb-3 h-8 w-8 opacity-80" />
                {permissionState === "loading" && "Preparing camera and microphone…"}
                {permissionState === "denied" &&
                  "Camera or microphone permission is blocked. You can still enter and adjust browser permissions."}
                {permissionState === "unsupported" &&
                  "This browser does not expose camera and microphone setup APIs."}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-5 shadow-md">
          <div className="mb-5">
            <div className="mb-2 flex items-center gap-2">
              <Settings className="h-5 w-5 text-primary" aria-hidden />
              <h2 className="text-lg font-semibold">Check your devices</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Choose your microphone, camera, and speaker before entering the consultation.
            </p>
          </div>

          <div className="space-y-4">
            <DeviceSelect
              label="Microphone"
              value={toSelectionValue(selection.audioInputId)}
              devices={audioInputs}
              fallbackPrefix="Microphone"
              onChange={(value) => updateSelection({ audioInputId: fromSelectionValue(value) })}
            />
            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Mic className="h-4 w-4" aria-hidden />
                Mic activity
              </div>
              <Progress value={micLevel} className="h-2" />
            </div>
            <DeviceSelect
              label="Camera"
              value={toSelectionValue(selection.videoInputId)}
              devices={videoInputs}
              fallbackPrefix="Camera"
              onChange={(value) => updateSelection({ videoInputId: fromSelectionValue(value) })}
            />
            <DeviceSelect
              label="Speaker"
              value={toSelectionValue(selection.audioOutputId)}
              devices={audioOutputs}
              fallbackPrefix="Speaker"
              emptyLabel="Browser default speaker"
              onChange={(value) => updateSelection({ audioOutputId: fromSelectionValue(value) })}
            />
          </div>

          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={enter}>
              Enter without changing
            </Button>
            <Button type="button" onClick={enter}>
              Enter consultation
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

function DeviceSelect({
  label,
  value,
  devices,
  fallbackPrefix,
  emptyLabel = "Browser default",
  onChange,
}: {
  label: string;
  value: string;
  devices: MediaDeviceInfo[];
  fallbackPrefix: string;
  emptyLabel?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder={emptyLabel} />
        </SelectTrigger>
        <SelectContent className="z-[270]">
          <SelectItem value={NO_DEVICE}>{emptyLabel}</SelectItem>
          {devices.filter((device) => device.deviceId.length > 0).map((device, index) => (
            <SelectItem key={device.deviceId || `${device.kind}-${index}`} value={device.deviceId}>
              {deviceLabel(device, `${fallbackPrefix} ${index + 1}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export default TeleconsultationDeviceSetup;
