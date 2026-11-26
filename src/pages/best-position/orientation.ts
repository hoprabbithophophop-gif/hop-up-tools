// 端末の傾きから、覗き窓の向き(左右・上下)を取り出す。
import * as THREE from "three";

export type TiltPermission = "granted" | "denied" | "unsupported";

/** 傾きの許可を求める。iPhone は指で押した処理の中でしか出せないので、ボタンを押した時に呼ぶ */
export async function requestTilt(): Promise<TiltPermission> {
  if (typeof window === "undefined" || typeof DeviceOrientationEvent === "undefined") return "unsupported";
  const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
  if (typeof ask !== "function") return "granted";
  try {
    return (await ask.call(DeviceOrientationEvent)) === "granted" ? "granted" : "denied";
  } catch {
    return "denied";
  }
}

const euler = new THREE.Euler();
const q = new THREE.Quaternion();
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const q0 = new THREE.Quaternion();
const zee = new THREE.Vector3(0, 0, 1);
const fwd = new THREE.Vector3();
const RAD = Math.PI / 180;

/** 傾きの値(度)から、端末の背面が向いている向きを返す。yaw は右回りが＋、pitch は上が＋(ラジアン) */
export function tiltToYawPitch(alpha: number, beta: number, gamma: number, screenAngle: number): { yaw: number; pitch: number } {
  euler.set(beta * RAD, alpha * RAD, -gamma * RAD, "YXZ");
  q.setFromEuler(euler).multiply(q1).multiply(q0.setFromAxisAngle(zee, -screenAngle * RAD));
  fwd.set(0, 0, -1).applyQuaternion(q);
  return { yaw: Math.atan2(fwd.x, -fwd.z), pitch: Math.asin(Math.max(-1, Math.min(1, fwd.y))) };
}

export function wrapAngle(a: number): number {
  let x = a;
  while (x > Math.PI) x -= 2 * Math.PI;
  while (x < -Math.PI) x += 2 * Math.PI;
  return x;
}
