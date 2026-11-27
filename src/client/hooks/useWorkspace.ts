import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type {
  CameraDeviceSummary,
  DeviceHoursResponse,
  HourDetailResponse,
  LibraryResponse,
  PlaybackRequest,
  SettingsResponse,
} from "../../shared/contracts";
import { formatHourId } from "../../shared/time";
import { api, getErrorMessage } from "../api/client";

type AppPhase = "loading" | "empty" | "ready" | "error";
type ResourcePhase = "idle" | "loading" | "ready" | "error";

interface PendingPlayback {
  epoch: number;
  autoplay: boolean;
}

export interface WorkspaceState {
  appPhase: AppPhase;
  fatalError: string | null;
  settings: SettingsResponse | null;
  library: LibraryResponse | null;
  devices: CameraDeviceSummary[];
  selectedDeviceId: string | null;
  selectedDevice: CameraDeviceSummary | null;
  devicePhase: ResourcePhase;
  deviceError: string | null;
  deviceHours: DeviceHoursResponse | null;
  selectedHourId: string | null;
  hourPhase: ResourcePhase;
  hourError: string | null;
  hourDetail: HourDetailResponse | null;
  playbackRequest: PlaybackRequest | null;
  bootstrap: () => Promise<void>;
  setLibraryPath: (libraryPath: string) => Promise<void>;
  selectDevice: (deviceId: string) => void;
  selectHour: (hourId: string) => void;
  refreshHour: (positionEpoch?: number | null) => void;
  reloadLibrary: () => Promise<void>;
  jumpToEpoch: (epoch: number, autoplay?: boolean) => string | null;
}

export function useWorkspace(): WorkspaceState {
  const [appPhase, setAppPhase] = useState<AppPhase>("loading");
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [library, setLibrary] = useState<LibraryResponse | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(
    null,
  );
  const [devicePhase, setDevicePhase] = useState<ResourcePhase>("idle");
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [deviceHours, setDeviceHours] =
    useState<DeviceHoursResponse | null>(null);
  const [selectedHourId, setSelectedHourId] = useState<string | null>(
    null,
  );
  const [hourPhase, setHourPhase] = useState<ResourcePhase>("idle");
  const [hourError, setHourError] = useState<string | null>(null);
  const [hourDetail, setHourDetail] =
    useState<HourDetailResponse | null>(null);
  const [hourReloadToken, setHourReloadToken] = useState(0);
  const [playbackRequest, setPlaybackRequest] =
    useState<PlaybackRequest | null>(null);

  const playbackNonceRef = useRef(0);
  const deviceRequestRef = useRef(0);
  const hourRequestRef = useRef(0);
  const pendingPlaybackRef = useRef<PendingPlayback | null>(null);
  const selectedHourRef = useRef<string | null>(null);
  const settingsRef = useRef<SettingsResponse | null>(null);

  useEffect(() => {
    selectedHourRef.current = selectedHourId;
  }, [selectedHourId]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const issuePlayback = useCallback((epoch: number, autoplay: boolean) => {
    playbackNonceRef.current += 1;
    setPlaybackRequest({
      epoch,
      autoplay,
      nonce: playbackNonceRef.current,
    });
  }, []);

  const loadLibrary = useCallback(async (signal?: AbortSignal) => {
    setAppPhase("loading");
    setFatalError(null);

    try {
      const nextSettings = await api.getSettings(signal);
      setSettings(nextSettings);

      if (!nextSettings.selectedPath) {
        setLibrary(null);
        setSelectedDeviceId(null);
        setDeviceHours(null);
        setSelectedHourId(null);
        setHourDetail(null);
        setAppPhase("empty");
        return;
      }

      const nextLibrary = await api.getLibrary(signal);
      setLibrary(nextLibrary);
      setAppPhase("ready");
      setSelectedDeviceId((current) => {
        if (
          current &&
          nextLibrary.devices.some((device) => device.id === current)
        ) {
          return current;
        }
        return nextLibrary.devices[0]?.id ?? null;
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setFatalError(getErrorMessage(error));
      setAppPhase("error");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadLibrary(controller.signal);
    return () => controller.abort();
  }, [loadLibrary]);

  useEffect(() => {
    if (!selectedDeviceId || !library) {
      setDeviceHours(null);
      setSelectedHourId(null);
      setHourDetail(null);
      return;
    }

    const requestId = ++deviceRequestRef.current;
    const controller = new AbortController();
    setDevicePhase("loading");
    setDeviceError(null);

    void api
      .getDeviceHours(selectedDeviceId, controller.signal)
      .then((response) => {
        if (requestId !== deviceRequestRef.current) {
          return;
        }
        setDeviceHours(response);
        setDevicePhase("ready");
        setSelectedHourId((current) => {
          if (current && response.hours.some((hour) => hour.id === current)) {
            return current;
          }
          return response.hours.at(-1)?.id ?? null;
        });
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (requestId !== deviceRequestRef.current) {
          return;
        }
        setDeviceError(getErrorMessage(error));
        setDevicePhase("error");
      });

    return () => controller.abort();
  }, [library, selectedDeviceId]);

  useEffect(() => {
    if (!selectedDeviceId || !selectedHourId) {
      setHourDetail(null);
      setHourPhase("idle");
      return;
    }

    const requestId = ++hourRequestRef.current;
    const controller = new AbortController();
    setHourPhase("loading");
    setHourError(null);
    setHourDetail(null);
    setPlaybackRequest(null);

    void api
      .getHourDetail(selectedDeviceId, selectedHourId, controller.signal)
      .then((response) => {
        if (requestId !== hourRequestRef.current) {
          return;
        }
        setHourDetail(response);
        setHourPhase("ready");

        const pending = pendingPlaybackRef.current;
        pendingPlaybackRef.current = null;
        const firstClip = response.clips[0];
        if (pending) {
          issuePlayback(pending.epoch, pending.autoplay);
        } else if (firstClip) {
          issuePlayback(firstClip.startEpoch, false);
        }
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (requestId !== hourRequestRef.current) {
          return;
        }
        setHourError(getErrorMessage(error));
        setHourPhase("error");
      });

    return () => controller.abort();
  }, [
    hourReloadToken,
    issuePlayback,
    selectedDeviceId,
    selectedHourId,
  ]);

  const bootstrap = useCallback(async () => {
    await loadLibrary();
  }, [loadLibrary]);

  const setLibraryPath = useCallback(
    async (libraryPath: string) => {
      setAppPhase("loading");
      setFatalError(null);
      try {
        const nextLibrary = await api.setLibraryPath(libraryPath);
        const nextSettings = await api.getSettings();
        setSettings(nextSettings);
        setLibrary(nextLibrary);
        setSelectedDeviceId((current) => {
          if (
            current &&
            nextLibrary.devices.some((device) => device.id === current)
          ) {
            return current;
          }
          return nextLibrary.devices[0]?.id ?? null;
        });
        setSelectedHourId(null);
        setHourDetail(null);
        setAppPhase("ready");
      } catch (error) {
        setFatalError(getErrorMessage(error));
        setAppPhase(
          settingsRef.current?.selectedPath ? "ready" : "empty",
        );
        throw error;
      }
    },
    [],
  );

  const selectDevice = useCallback((deviceId: string) => {
    pendingPlaybackRef.current = null;
    setSelectedDeviceId(deviceId);
    setSelectedHourId(null);
    setHourDetail(null);
    setPlaybackRequest(null);
  }, []);

  const selectHour = useCallback((hourId: string) => {
    pendingPlaybackRef.current = null;
    setSelectedHourId(hourId);
  }, []);

  const refreshHour = useCallback((positionEpoch?: number | null) => {
    if (positionEpoch !== undefined && positionEpoch !== null) {
      pendingPlaybackRef.current = {
        epoch: positionEpoch,
        autoplay: false,
      };
    }
    setHourReloadToken((current) => current + 1);
  }, []);

  const reloadLibrary = useCallback(async () => {
    await loadLibrary();
  }, [loadLibrary]);

  const jumpToEpoch = useCallback(
    (epoch: number, autoplay = true): string | null => {
      const targetHourId = formatHourId(epoch);
      if (targetHourId === selectedHourRef.current) {
        if (hourDetail) {
          issuePlayback(epoch, autoplay);
          return null;
        }
        pendingPlaybackRef.current = { epoch, autoplay };
        setHourReloadToken((current) => current + 1);
        return null;
      }

      const targetHour = deviceHours?.hours.find(
        (hour) => hour.id === targetHourId,
      );
      if (!targetHour) {
        return "这个时间不属于当前设备的可播放小时。";
      }

      pendingPlaybackRef.current = { epoch, autoplay };
      setSelectedHourId(targetHour.id);
      return null;
    },
    [deviceHours, hourDetail, issuePlayback],
  );

  const devices = library?.devices ?? [];
  const selectedDevice =
    devices.find((device) => device.id === selectedDeviceId) ?? null;

  return {
    appPhase,
    fatalError,
    settings,
    library,
    devices,
    selectedDeviceId,
    selectedDevice,
    devicePhase,
    deviceError,
    deviceHours,
    selectedHourId,
    hourPhase,
    hourError,
    hourDetail,
    playbackRequest,
    bootstrap,
    setLibraryPath,
    selectDevice,
    selectHour,
    refreshHour,
    reloadLibrary,
    jumpToEpoch,
  };
}
