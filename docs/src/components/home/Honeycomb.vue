<template>
    <div class="honeycomb" aria-hidden="true">
        <div
            v-for="(hex, index) in hexes"
            :key="index"
            class="hex"
            :class="{ shown: images[index] }"
            :style="{
                '--x': hex.x,
                '--y': hex.y,
                '--delay': `${index * 0.04}s`,
                backgroundImage: images[index] ? `url(${images[index]})` : 'none',
            }"></div>
    </div>
</template>

<script setup>
import { ref, onMounted } from "vue";

const radius = 2;
const totalImages = 33;
const base = import.meta.env.BASE_URL.endsWith("/") ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + "/";
const images = ref([]);

const hexes = [];
for (let column = 0; column <= 2 * radius; column++) {
    const offset = Math.abs(column - radius);
    for (let row = 0; row < 2 * radius + 1 - offset; row++) {
        hexes.push({ x: column * 0.75, y: row + offset / 2 });
    }
}

onMounted(() => {
    const pool = Array.from({ length: totalImages }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    images.value = pool.slice(0, hexes.length).map((number) => `${base}honeycomb/${number}.png`);
});
</script>

<style scoped>
.honeycomb {
    --size: 88px;
    --gap: 1.06;
    position: relative;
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
    opacity: 0;
}

.hex.shown {
    opacity: 1;
    animation: hex-in 0.4s ease-out var(--delay) both;
}

@keyframes hex-in {
    from {
        opacity: 0;
        transform: scale(0.85);
    }
}

@media (prefers-reduced-motion: reduce) {
    .hex.shown {
        animation: none;
    }
}
</style>
