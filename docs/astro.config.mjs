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
      logo: { src: './src/assets/receipt.svg', alt: '' },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/david-loe/abrechnung' },
        { icon: 'seti:docker', label: 'Docker Hub', href: 'https://hub.docker.com/u/davidloe' }
      ],
      locales: { root: { label: 'Deutsch', lang: 'de' } },
      sidebar: [
        { label: 'Überblick', link: '/' },
        { label: 'Handbuch', items: ['reisekosten', 'auslagen'] },
        {
          label: 'Schritt für Schritt',
          items: Array.from(groups, ([label, items]) => ({ label, items: items.map(({ id }) => `anleitungen/${id}`) }))
        },
        { label: 'Betrieb', items: ['hosting', 'production-setup'] },
        { label: 'REST-API', link: '/api/' }
      ],
      customCss: ['./src/style.css']
    })
  ]
})
