import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useAirportAudio } from "./useAirportAudio";

describe("Airport sound controls", () => {
  it("starts with sound off until a visitor enables it", () => {
    const { result } = renderHook(() => useAirportAudio());
    expect(result.current.enabled).toBe(false);
  });

  it("keeps the visitor's volume within the playback range", () => {
    const { result } = renderHook(() => useAirportAudio());
    act(() => result.current.changeVolume(0.25));
    expect(result.current.volume).toBe(0.25);
    act(() => result.current.changeVolume(-1));
    expect(result.current.volume).toBe(0);
    act(() => result.current.changeVolume(2));
    expect(result.current.volume).toBe(1);
  });
});