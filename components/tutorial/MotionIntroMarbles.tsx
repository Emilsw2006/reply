import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Image, StyleSheet, LayoutChangeEvent, PanResponder } from 'react-native';

const MARBLE_R = 21;
const MAX_SPEED = 130;
/** Radio mínimo entre centros al apilar sobre el dedo (evita solapamiento total en el modelo). */
const STACK_OFFSET_R = 2.8;
/** Qué tan rápido convergen al punto del dedo (0–1 por frame). */
const FOLLOW_STRENGTH = 0.52;

type Ball = { x: number; y: number; vx: number; vy: number };

type Props = {
    sources: number[];
};

function ringRadii(L: number) {
    const Rin = L * (68 / 290);
    const Rout = Math.min(L * 0.38, L / 2 - MARBLE_R - 12);
    return { Rin, Rout };
}

function clampBallCenterInRing(
    x: number,
    y: number,
    cx: number,
    cy: number,
    Rin: number,
    Rout: number,
): { x: number; y: number } {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return { x: cx + Rin, y: cy };
    const nx = dx / d;
    const ny = dy / d;
    if (d > Rout) {
        return { x: cx + nx * Rout, y: cy + ny * Rout };
    }
    if (d < Rin) {
        return { x: cx + nx * Rin, y: cy + ny * Rin };
    }
    return { x, y };
}

/**
 * Canicas en anillo. Con el dedo pulsado, **todas** siguen el contacto y se amontonan;
 * al soltar, se dispersan con velocidades variadas y vuelven rebotes + movimiento irregular.
 */
export default function MotionIntroMarbles({ sources }: Props) {
    const [size, setSize] = useState(0);
    const ballsRef = useRef<Ball[] | null>(null);
    const [, setFrame] = useState(0);

    const touchRef = useRef({ active: false, x: 0, y: 0 });

    const initBalls = useCallback((L: number) => {
        const cx = L / 2;
        const cy = L / 2;
        const { Rin, Rout } = ringRadii(L);
        const mid = (Rin + Rout) / 2;
        const n = sources.length;
        const balls: Ball[] = [];
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.35;
            balls.push({
                x: cx + Math.cos(a) * mid,
                y: cy + Math.sin(a) * mid,
                vx: (Math.random() - 0.5) * 85,
                vy: (Math.random() - 0.5) * 85,
            });
        }
        ballsRef.current = balls;
    }, [sources.length]);

    const onLayout = useCallback(
        (e: LayoutChangeEvent) => {
            const { width: w, height: h } = e.nativeEvent.layout;
            const L = Math.min(w, h);
            if (L > 0) {
                initBalls(L);
                setSize(L);
            }
        },
        [initBalls],
    );

    const scatterAllOnRelease = useCallback(() => {
        const balls = ballsRef.current;
        if (!balls) return;
        const n = balls.length;
        for (let i = 0; i < n; i++) {
            const base = (i / n) * Math.PI * 2 + Math.random() * 0.85;
            const mag = 95 + Math.random() * 75;
            balls[i].vx = Math.cos(base) * mag;
            balls[i].vy = Math.sin(base) * mag;
        }
    }, []);

    const panResponder = useMemo(
        () =>
            PanResponder.create({
                onStartShouldSetPanResponder: () => true,
                onMoveShouldSetPanResponder: () => true,
                onPanResponderGrant: (evt) => {
                    touchRef.current = {
                        active: true,
                        x: evt.nativeEvent.locationX,
                        y: evt.nativeEvent.locationY,
                    };
                },
                onPanResponderMove: (evt) => {
                    touchRef.current = {
                        active: true,
                        x: evt.nativeEvent.locationX,
                        y: evt.nativeEvent.locationY,
                    };
                },
                onPanResponderRelease: () => {
                    touchRef.current = { ...touchRef.current, active: false };
                    scatterAllOnRelease();
                },
                onPanResponderTerminate: () => {
                    touchRef.current = { ...touchRef.current, active: false };
                    scatterAllOnRelease();
                },
            }),
        [scatterAllOnRelease],
    );

    useEffect(() => {
        if (size <= 0 || !ballsRef.current) return;

        const cx = size / 2;
        const cy = size / 2;
        const { Rin, Rout } = ringRadii(size);
        const dt = 1 / 55;

        let rafId = 0;
        const loop = () => {
            const balls = ballsRef.current;
            if (!balls) {
                rafId = requestAnimationFrame(loop);
                return;
            }

            const touch = touchRef.current;
            const n = balls.length;

            if (touch.active) {
                const p = clampBallCenterInRing(touch.x, touch.y, cx, cy, Rin, Rout);
                for (let i = 0; i < n; i++) {
                    const a = (i / n) * Math.PI * 2;
                    let tx = p.x + STACK_OFFSET_R * Math.cos(a);
                    let ty = p.y + STACK_OFFSET_R * Math.sin(a);
                    const tClamped = clampBallCenterInRing(tx, ty, cx, cy, Rin, Rout);
                    tx = tClamped.x;
                    ty = tClamped.y;
                    balls[i].x += (tx - balls[i].x) * FOLLOW_STRENGTH;
                    balls[i].y += (ty - balls[i].y) * FOLLOW_STRENGTH;
                    balls[i].vx = 0;
                    balls[i].vy = 0;
                }
            } else {
                for (let i = 0; i < balls.length; i++) {
                    balls[i].vx += (Math.random() - 0.5) * 12 * dt;
                    balls[i].vy += (Math.random() - 0.5) * 12 * dt;
                    balls[i].vx *= 0.998;
                    balls[i].vy *= 0.998;

                    const sp = Math.hypot(balls[i].vx, balls[i].vy);
                    if (sp > MAX_SPEED) {
                        balls[i].vx = (balls[i].vx / sp) * MAX_SPEED;
                        balls[i].vy = (balls[i].vy / sp) * MAX_SPEED;
                    }

                    balls[i].x += balls[i].vx * dt;
                    balls[i].y += balls[i].vy * dt;
                }

                for (let i = 0; i < balls.length; i++) {
                    const dx = balls[i].x - cx;
                    const dy = balls[i].y - cy;
                    const d = Math.hypot(dx, dy);
                    if (d < 1e-6) continue;

                    if (d > Rout) {
                        const nx = dx / d;
                        const ny = dy / d;
                        balls[i].x = cx + nx * (Rout - 0.5);
                        balls[i].y = cy + ny * (Rout - 0.5);
                        const vn = balls[i].vx * nx + balls[i].vy * ny;
                        if (vn > 0) {
                            balls[i].vx -= 1.9 * vn * nx;
                            balls[i].vy -= 1.9 * vn * ny;
                        }
                    }
                    if (d < Rin) {
                        const nx = dx / d;
                        const ny = dy / d;
                        balls[i].x = cx + nx * (Rin + 0.5);
                        balls[i].y = cy + ny * (Rin + 0.5);
                        const vn = balls[i].vx * nx + balls[i].vy * ny;
                        if (vn < 0) {
                            balls[i].vx -= 1.9 * vn * nx;
                            balls[i].vy -= 1.9 * vn * ny;
                        }
                    }
                }

                for (let i = 0; i < balls.length; i++) {
                    for (let j = i + 1; j < balls.length; j++) {
                        const dx = balls[j].x - balls[i].x;
                        const dy = balls[j].y - balls[i].y;
                        const dist = Math.hypot(dx, dy);
                        const minD = MARBLE_R * 2;
                        if (dist >= minD || dist < 1e-6) continue;

                        const nx = dx / dist;
                        const ny = dy / dist;
                        const overlap = minD - dist;
                        balls[i].x -= nx * overlap * 0.5;
                        balls[i].y -= ny * overlap * 0.5;
                        balls[j].x += nx * overlap * 0.5;
                        balls[j].y += ny * overlap * 0.5;

                        const v1n = balls[i].vx * nx + balls[i].vy * ny;
                        const v2n = balls[j].vx * nx + balls[j].vy * ny;
                        if (v2n - v1n >= 0) continue;

                        const tx = -ny;
                        const ty = nx;
                        const v1t = balls[i].vx * tx + balls[i].vy * ty;
                        const v2t = balls[j].vx * tx + balls[j].vy * ty;

                        balls[i].vx = v2n * nx + v1t * tx;
                        balls[i].vy = v2n * ny + v1t * ty;
                        balls[j].vx = v1n * nx + v2t * tx;
                        balls[j].vy = v1n * ny + v2t * ty;
                    }
                }
            }

            setFrame((f) => f + 1);
            rafId = requestAnimationFrame(loop);
        };

        rafId = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(rafId);
    }, [size]);

    const balls = ballsRef.current;
    return (
        <View
            style={styles.arena}
            onLayout={onLayout}
            {...panResponder.panHandlers}
            collapsable={false}
        >
            {size > 0 &&
                sources.map((src, idx) => {
                    const b = balls?.[idx];
                    if (!b) return null;
                    return (
                        <View
                            key={`marble-${idx}`}
                            pointerEvents="none"
                            style={[
                                styles.marbleWrap,
                                {
                                    left: b.x - MARBLE_R,
                                    top: b.y - MARBLE_R,
                                },
                            ]}
                        >
                            <Image source={src} style={styles.marbleImage} resizeMode="cover" />
                        </View>
                    );
                })}
        </View>
    );
}

const styles = StyleSheet.create({
    arena: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 1,
    },
    marbleWrap: {
        position: 'absolute',
        width: MARBLE_R * 2,
        height: MARBLE_R * 2,
        zIndex: 1,
    },
    marbleImage: {
        width: MARBLE_R * 2,
        height: MARBLE_R * 2,
        borderRadius: MARBLE_R,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.25)',
    },
});
