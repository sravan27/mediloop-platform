import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTeleconsultationShell } from "@/components/teleconsultation/TeleconsultationShellContext";
import type {
  JitsiAvailableDevices,
  TeleconsultationDeviceSelection,
  TeleconsultationMediaDevice,
} from "@/components/teleconsultation/TeleconsultationJitsiEmbed";
import { saveTeleconsultationDevicePreferences } from "./teleconsultationDevicePreferences";
import { toast } from "@/components/ui/use-toast";

const NO_DEVICE = "__default__";

function toSelectionValue(value: string | undefined): string {
  return value && value.length > 0 ? value : NO_DEVICE;
}

function fromSelectionValue(value: string): string | undefined {
  return value === NO_DEVICE ? undefined : value;
}

function deviceLabel(device: TeleconsultationMediaDevice, fallback: string) {
  return device.label?.trim() || fallback;
}

const emptyDevices: JitsiAvailableDevices = {
  audioInput: [],
  audioOutput: [],
  videoInput: [],
};

function mapBrowserDevices(list: MediaDeviceInfo[]): JitsiAvailableDevices {
  return {
    audioInput: list
      .filter((device) => device.kind === "audioinput")
      .map((device) => ({
        deviceId: device.deviceId,
        groupId: device.groupId,
        kind: device.kind,
        label: device.label,
      })),
    audioOutput: list
      .filter((device) => device.kind === "audiooutput")
      .map((device) => ({
        deviceId: device.deviceId,
        groupId: device.groupId,
        kind: device.kind,
        label: device.label,
      })),
    videoInput: list
      .filter((device) => device.kind === "videoinput")
      .map((device) => ({
        deviceId: device.deviceId,
        groupId: device.groupId,
        kind: device.kind,
        label: device.label,
      })),
  };
}

function mergeDeviceLists(
  primary: TeleconsultationMediaDevice[] = [],
  fallback: TeleconsultationMediaDevice[] = [],
): TeleconsultationMediaDevice[] {
  const seen = new Set<string>();
  return [...primary, ...fallback].filter((device) => {
    if (!device.deviceId || seen.has(device.deviceId)) return false;
    seen.add(device.deviceId);
    return true;
  });
}

export function TeleconsultationDeviceSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { getJitsiApi } = useTeleconsultationShell();
  const [devices, setDevices] = useState<JitsiAvailableDevices>(emptyDevices);
  const [selection, setSelection] = useState<TeleconsultationDeviceSelection>({});
  const [loading, setLoading] = useState(false);
  const [outputSupported, setOutputSupported] = useState(true);
  const [applyMessage, setApplyMessage] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  const loadDevices = useCallback(async () => {
    const api = getJitsiApi();
    setLoading(true);
    try {
      const browserDevices = navigator.mediaDevices?.enumerateDevices
        ? mapBrowserDevices(await navigator.mediaDevices.enumerateDevices())
        : emptyDevices;
      if (!api) {
        setDevices(browserDevices);
        setOutputSupported(browserDevices.audioOutput?.length ? true : false);
        return;
      }
      const [available, current, outputChangeAvailable] = await Promise.all([
        api.getAvailableDevices?.() ?? Promise.resolve(emptyDevices),
        api.getCurrentDevices?.() ?? Promise.resolve({}),
        api.isDeviceChangeAvailable?.("output") ?? Promise.resolve(true),
      ]);
      setDevices({
        audioInput: mergeDeviceLists(available.audioInput, browserDevices.audioInput),
        audioOutput: mergeDeviceLists(available.audioOutput, browserDevices.audioOutput),
        videoInput: mergeDeviceLists(available.videoInput, browserDevices.videoInput),
      });
      setSelection({
        audioInputId: current.audioInput?.deviceId,
        audioOutputId: current.audioOutput?.deviceId,
        videoInputId: current.videoInput?.deviceId,
      });
      setOutputSupported(
        Boolean(api.setAudioOutputDevice) &&
          (outputChangeAvailable || (browserDevices.audioOutput?.length ?? 0) > 0),
      );
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not load devices",
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setLoading(false);
    }
  }, [getJitsiApi]);

  useEffect(() => {
    if (open) void loadDevices();
  }, [loadDevices, open]);

  const apply = async () => {
    setApplyMessage(null);
    setApplyError(null);
    const api = getJitsiApi();
    if (!api) {
      saveTeleconsultationDevicePreferences(selection);
      const message =
        "Saved your device preference. The live video room is not ready for device switching yet, so this will apply when the room reconnects or on your next join.";
      setApplyMessage(message);
      toast({ title: "Device preference saved", description: message });
      return;
    }
    setLoading(true);
    try {
      const audioInput = devices.audioInput?.find((d) => d.deviceId === selection.audioInputId);
      const audioOutput = devices.audioOutput?.find((d) => d.deviceId === selection.audioOutputId);
      const videoInput = devices.videoInput?.find((d) => d.deviceId === selection.videoInputId);
      const applied: string[] = [];
      const skipped: string[] = [];

      if (selection.audioInputId) {
        if (api.setAudioInputDevice) {
          await api.setAudioInputDevice(audioInput?.label ?? "", selection.audioInputId);
          applied.push("microphone");
        } else {
          skipped.push("microphone switching is not supported by this Jitsi session");
        }
      }
      if (selection.audioOutputId) {
        if (outputSupported && api.setAudioOutputDevice) {
          await api.setAudioOutputDevice(audioOutput?.label ?? "", selection.audioOutputId);
          applied.push("speaker");
        } else {
          skipped.push("speaker switching is not supported by this browser/session");
        }
      }
      if (selection.videoInputId) {
        if (api.setVideoInputDevice) {
          await api.setVideoInputDevice(videoInput?.label ?? "", selection.videoInputId);
          applied.push("camera");
        } else {
          skipped.push("camera switching is not supported by this Jitsi session");
        }
      }
      saveTeleconsultationDevicePreferences(selection);
      const successMessage =
        applied.length > 0
          ? `Applied ${applied.join(", ")}.`
          : "Saved your device preference. No live device change was needed.";
      setApplyMessage(
        skipped.length > 0 ? `${successMessage} ${skipped.join("; ")}.` : successMessage,
      );
      toast({ title: "Device settings updated", description: successMessage });
    } catch (e) {
      setApplyError(e instanceof Error ? e.message : "Try another device.");
      toast({
        variant: "destructive",
        title: "Could not change devices",
        description: e instanceof Error ? e.message : "Try another device.",
      });
    } finally {
      setLoading(false);
    }
  };

  const updateSelection = (patch: Partial<TeleconsultationDeviceSelection>) => {
    setApplyMessage(null);
    setApplyError(null);
    setSelection((current) => ({ ...current, ...patch }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="z-[260] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" aria-hidden />
            Audio and video settings
          </DialogTitle>
          <DialogDescription>
            Change the devices used for this teleconsultation. Speaker switching depends on browser support.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <JitsiDeviceSelect
            label="Microphone"
            value={toSelectionValue(selection.audioInputId)}
            devices={devices.audioInput ?? []}
            fallbackPrefix="Microphone"
            onChange={(value) => updateSelection({ audioInputId: fromSelectionValue(value) })}
          />
          <JitsiDeviceSelect
            label="Camera"
            value={toSelectionValue(selection.videoInputId)}
            devices={devices.videoInput ?? []}
            fallbackPrefix="Camera"
            onChange={(value) => updateSelection({ videoInputId: fromSelectionValue(value) })}
          />
          <JitsiDeviceSelect
            label="Speaker"
            value={toSelectionValue(selection.audioOutputId)}
            devices={devices.audioOutput ?? []}
            fallbackPrefix="Speaker"
            disabled={!outputSupported}
            helperText={
              outputSupported
                ? undefined
                : "Your browser does not allow speaker switching from embedded calls."
            }
            onChange={(value) => updateSelection({ audioOutputId: fromSelectionValue(value) })}
          />
        </div>

        {applyMessage && (
          <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">
            {applyMessage}
          </div>
        )}
        {applyError && (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {applyError}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button type="button" variant="outline" onClick={() => void loadDevices()} disabled={loading}>
            Refresh
          </Button>
          <Button type="button" onClick={() => void apply()} disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function JitsiDeviceSelect({
  label,
  value,
  devices,
  fallbackPrefix,
  disabled,
  helperText,
  onChange,
}: {
  label: string;
  value: string;
  devices: TeleconsultationMediaDevice[];
  fallbackPrefix: string;
  disabled?: boolean;
  helperText?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger>
          <SelectValue placeholder="Browser default" />
        </SelectTrigger>
        <SelectContent className="z-[270]">
          <SelectItem value={NO_DEVICE}>Browser default</SelectItem>
          {devices.filter((device) => device.deviceId.length > 0).map((device, index) => (
            <SelectItem key={device.deviceId || `${device.kind}-${index}`} value={device.deviceId}>
              {deviceLabel(device, `${fallbackPrefix} ${index + 1}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {helperText ? <p className="text-xs text-muted-foreground">{helperText}</p> : null}
    </div>
  );
}
