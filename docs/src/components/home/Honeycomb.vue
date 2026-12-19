<template>
    <button type="button" class="honeycomb" aria-label="Show other plugin previews" @click="shuffle">
        <span
            v-for="(hex, index) in hexes"
            :key="index"
            class="hex"
            :style="{
                '--x': hex.x,
                '--y': hex.y,
                backgroundImage: previous[index] ? `url(${previous[index]})` : 'none',
            }">
            <span
                v-if="images[index]"
                :key="round"
                class="face"
                :style="{
                    '--delay': `${(round % 2 ? index : hexes.length - 1 - index) * 0.04}s`,
                    backgroundImage: `url(${images[index]})`,
                }"></span>
        </span>
    </button>
</template>

<script setup>
import { ref, onMounted } from "vue";

const radius = 2;
const totalImages = 33;
const base = import.meta.env.BASE_URL.endsWith("/") ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + "/";
const images = ref([]);
const previous = ref([]);
const round = ref(0);
let sweeping = false;

const hexes = [];
for (let column = 0; column <= 2 * radius; column++) {
    const offset = Math.abs(column - radius);
    for (let row = 0; row < 2 * radius + 1 - offset; row++) {
        hexes.push({ x: column * 0.75, y: row + offset / 2 });
    }
}

function shuffle() {
    if (!sweeping) {
        sweeping = true;
        const pool = Array.from({ length: totalImages }, (_, i) => i + 1);
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        previous.value = images.value;
        images.value = pool.slice(0, hexes.length).map((number) => `${base}honeycomb/${number}.png`);
        round.value++;
        setTimeout(() => (sweeping = false), (hexes.length - 1) * 40 + 400);
    }
}

onMounted(shuffle);
</script>

<style scoped>
.honeycomb {
    --size: 88px;
    --gap: 1.06;
    position: relative;
    display: block;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    width: calc(var(--size) * (1 + 1.5 * v-bind(radius) * var(--gap)));
    height: calc(var(--size) * 0.866 * (1 + 2 * v-bind(radius) * var(--gap)));
}

.hex {
    position: absolute;
    width: var(--size);
    height: calc(var(--size) * 0.866);
    left: calc(var(--x) * var(--size) * var(--gap));
    top: calc(var(--y) * var(--size) * 0.866 * var(--gap));
    background-size: cover;
    background-position: center;
    clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%);
}

.face {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: center;
    animation: hex-in 0.4s ease-out var(--delay) both;
}

@keyframes hex-in {
    from {
        opacity: 0;
        transform: scale(0.85);
    }
}

@media (prefers-reduced-motion: reduce) {
    .face {
        animation: none;
    }
}
</style>
