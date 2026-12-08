import { createRouter, createWebHistory } from 'vue-router'
import type { Role } from '@/api/types'
import ApprenantLayout from '@/layouts/ApprenantLayout.vue'
import StaffLayout from '@/layouts/StaffLayout.vue'
import { useAuthStore } from '@/stores/auth'

declare module 'vue-router' {
  interface RouteMeta {
    // Rôles autorisés (cumulés avec ceux des routes parentes). L'API refuse de toute façon (RG12).
    roles?: Role[]
    public?: boolean
    title?: string
  }
}

const apprenant: Role[] = ['apprenant']
const formateur: Role[] = ['formateur']
const gestionnaire: Role[] = ['gestionnaire']
const equipe: Role[] = ['formateur', 'gestionnaire']

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    {
      path: '/connexion',
      component: () => import('@/views/auth/LoginView.vue'),
      meta: { public: true, title: 'Connexion' },
    },
    {
      // Retour de Keycloak (mode oidc) : adresse couverte par https://emarge.asgard.internal/*.
      path: '/connexion/retour',
      component: () => import('@/views/auth/CallbackView.vue'),
      meta: { public: true, title: 'Connexion' },
    },

    // --- Apprenant ---
    {
      path: '/signer',
      component: () => import('@/views/apprenant/SignerView.vue'),
      meta: { roles: apprenant, title: 'Signer' },
    },
    {
      path: '/apprenant/scanner',
      component: () => import('@/views/apprenant/ScannerView.vue'),
      meta: { roles: apprenant, title: 'Scanner le code' },
    },
    {
      path: '/apprenant/confirmation/:id',
      component: () => import('@/views/apprenant/ConfirmationView.vue'),
      meta: { roles: apprenant, title: 'Signature enregistrée' },
    },
    {
      path: '/apprenant',
      component: ApprenantLayout,
      meta: { roles: apprenant },
      children: [
        {
          path: '',
          component: () => import('@/views/apprenant/AujourdhuiView.vue'),
          meta: { title: "Aujourd'hui" },
        },
        {
          path: 'emploi-du-temps',
          component: () => import('@/views/apprenant/EmploiDuTempsView.vue'),
          meta: { title: 'Emploi du temps' },
        },
        {
          path: 'assiduite',
          component: () => import('@/views/apprenant/AssiduiteView.vue'),
          meta: { title: 'Assiduité' },
        },
      ],
    },

    // --- Projection (plein écran, sans menu) ---
    {
      path: '/formateur/seances/:id/projection',
      component: () => import('@/views/formateur/ProjectionView.vue'),
      meta: { roles: formateur, title: 'Projection' },
    },

    // --- Équipe pédagogique et gestion (« / » seul est redirigé vers l'accueil du rôle) ---
    {
      path: '/',
      component: StaffLayout,
      meta: { roles: equipe },
      children: [
        {
          path: '/formateur',
          component: () => import('@/views/formateur/MaJourneeView.vue'),
          meta: { roles: formateur, title: 'Ma journée' },
        },
        {
          path: '/formateur/emploi-du-temps',
          component: () => import('@/views/formateur/EmploiDuTempsView.vue'),
          meta: { roles: formateur, title: 'Emploi du temps' },
        },
        {
          path: '/formateur/seances/:id/cloture',
          component: () => import('@/views/formateur/ClotureView.vue'),
          meta: { roles: formateur, title: 'Clôturer la feuille' },
        },
        {
          path: '/formateur/groupes',
          component: () => import('@/views/shared/GroupesView.vue'),
          meta: { roles: formateur, title: 'Mes groupes' },
        },
        {
          path: '/formateur/groupes/:id',
          component: () => import('@/views/shared/GroupeDetailView.vue'),
          meta: { roles: formateur, title: 'Groupe' },
        },
        {
          path: '/formateur/corrections',
          component: () => import('@/views/shared/CorrectionsView.vue'),
          meta: { roles: formateur, title: 'Corrections' },
        },
        {
          path: '/gestion/planning',
          component: () => import('@/views/gestion/PlanningView.vue'),
          meta: { roles: gestionnaire, title: 'Planning' },
        },
        {
          path: '/gestion/seances',
          component: () => import('@/views/gestion/SeancesView.vue'),
          meta: { roles: gestionnaire, title: 'Séances et feuilles' },
        },
        {
          path: '/gestion/groupes',
          component: () => import('@/views/shared/GroupesView.vue'),
          meta: { roles: gestionnaire, title: 'Groupes' },
        },
        {
          path: '/gestion/groupes/:id',
          component: () => import('@/views/shared/GroupeDetailView.vue'),
          meta: { roles: gestionnaire, title: 'Groupe' },
        },
        {
          path: '/gestion/corrections',
          component: () => import('@/views/shared/CorrectionsView.vue'),
          meta: { roles: gestionnaire, title: 'Corrections' },
        },
        {
          path: '/seances/:id/feuille',
          component: () => import('@/views/shared/FeuilleView.vue'),
          meta: { title: "Feuille d'émargement" },
        },
      ],
    },

    {
      path: '/:pathMatch(.*)*',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { public: true, title: 'Page introuvable' },
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.restore()

  if (to.meta.public) {
    return to.path === '/connexion' && auth.isAuthenticated ? auth.home : true
  }
  if (!auth.isAuthenticated) return { path: '/connexion', query: { redirect: to.fullPath } }
  if (to.path === '/') return auth.home

  // Liens interdits au rôle : retour à l'accueil du rôle (l'API refuse aussi, RG12).
  for (const record of to.matched) {
    const roles = record.meta.roles
    if (roles && !auth.hasRole(...roles)) return auth.home
  }
  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · Émarge` : 'Émarge'
})

export default router
