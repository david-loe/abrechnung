import starlight from '@astrojs/starlight'
import { defineConfig } from 'astro/config'
import { readProcesses } from './scripts/schema.ts'

const groups = Map.groupBy(readProcesses(), (process) => process.category)

export default defineConfig({
  site: 'https://david-loe.github.io',
  base: '/abrechnung',
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'abrechnung',
      locales: { root: { label: 'Deutsch', lang: 'de' } },
      sidebar: [
        { label: 'Überblick', link: '/' },
        ...Array.from(groups, ([label, items]) => ({ label, items: items.map(({ id }) => `anleitungen/${id}`) })),
        { label: 'REST-API', link: '/api/' }
      ],
      customCss: ['./src/style.css']
    })
  ]
})
