<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ code: number }>()
const ridges = computed(() => [0,1,2,3].map(layer => {
  const points = Array.from({ length: 151 }, (_, i) => {
    const x = i * 8
    const theta = props.code * .17 + layer * 4 + i * .094
    const h = Math.sin(theta)*36 + Math.cos(theta*2.7)*11 + Math.sin(theta*7)*4
    return x + ',' + (125 + layer*25 + h * (1-layer*.18))
  })
  return 'M0 300 L' + points.join(' ') + ' L1200 300Z'
}))
</script>
<template>
  <svg viewBox="0 0 1200 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="mist" x2="0" y2="1"><stop stop-color="#388db7"/><stop offset=".56" stop-color="#ffdfb4"/><stop offset="1" stop-color="#74d5cf"/></linearGradient>
      <linearGradient id="lake" x2="0" y2="1"><stop stop-color="#b9e8dd"/><stop offset="1" stop-color="#127293"/></linearGradient>
      <radialGradient id="sun"><stop stop-color="#fff5cb"/><stop offset="1" stop-color="#ffddaa" stop-opacity="0"/></radialGradient>
      <g id="house"><rect x="0" y="0" width="44" height="20" fill="#ffefd5"/><path d="M-7 0L6 -11H38L52 0Z M6 20V8H16V20 M26 8H38V14H26Z" fill="#123e57"/></g>
      <g id="pine"><path d="M0 0l-7 0 4-8-3 1 4-8-2 1 4-12 5 13-2-2 4 9-4-2 5 8Z" fill="#0e5362"/></g>
    </defs>
    <rect width="1200" height="360" fill="url(#mist)"/>
    <circle cx="844" cy="108" r="138" fill="url(#sun)"/><circle cx="844" cy="108" r="32" fill="#fffadc"/>
    <path v-for="(d,i) in ridges" :key="d" :d="d" fill="#0a5270" :opacity=".16+i*.18"/>
    <rect y="222" width="1200" height="145" fill="url(#lake)"/>
    <path v-for="i in 58" :key="i" :d="'M'+(800+Math.sin(i*42)*56)+' '+(223+i*2.6)+'h'+(20+i%6*9)" stroke="#fff1c8" opacity=".55"/>
    <path d="M1200 196L929 214 836 238 1200 253Z M1200 296L645 273 630 276 1200 313Z M780 360L1110 239 1122 239 829 360Z" fill="#206458"/>
    <use v-for="i in 29" :key="i" href="#pine" :transform="'translate('+(920+i*10)+' '+(225-9*Math.sin(i/5))+') scale('+(1+i%4*.31)+')'"/>
    <use href="#house" x="978" y="207"/><use href="#house" x="1030" y="210"/><use href="#house" x="1090" y="203"/>
    <g fill="none" stroke="#163e56" stroke-width="2"><path v-for="i in 6" :key="i" d="M0 0q8 0 11 5q3-6 10-6" :transform="'translate('+(670+i*20)+' '+(86-9*Math.sin(i)-i*4)+') scale('+(1-i*.09)+')'"/></g>
    <path d="M0 0H1200V360H0Z" fill="url(#shade)"/>
    <defs><linearGradient id="shade"><stop stop-color="#06263f"/><stop offset=".68" stop-color="#06263f" stop-opacity="0"/></linearGradient></defs>
  </svg>
</template>
