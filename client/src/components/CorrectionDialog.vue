<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { emargementsApi } from '@/api'
import type { Emargement, StatutCorrigeable } from '@/api/types'
import AppDialog from '@/components/ui/AppDialog.vue'
import StatusLabel from '@/components/ui/StatusLabel.vue'
import { errorMessage } from '@/composables/useAsync'
import { fullName, STATUT_EMARGEMENT } from '@/utils/labels'

// US09 / RG09 : correction motivée, tracée, sans suppression (RG10).
const props = defineProps<{ emargement: Emargement | null }>()
const emit = defineEmits<{ close: []; done: [] }>()

const OPTIONS: StatutCorrigeable[] = ['present', 'en_retard', 'absent', 'excuse']
const choices = computed(() => OPTIONS.filter((s) => s !== props.emargement?.statut))

const nouveau = ref<StatutCorrigeable | null>(null)
const motif = ref('')
const error = ref<string | null>(null)
const saving = ref(false)

watch(
  () => props.emargement,
  () => {
    nouveau.value = null
    motif.value = ''
    error.value = null
  },
)

const valid = computed(() => nouveau.value && motif.value.trim().length >= 3)

async function save() {
  if (!props.emargement?.id || !nouveau.value) return
  saving.value = true
  error.value = null
  try {
    await emargementsApi.corriger(props.emargement.id, nouveau.value, motif.value.trim())
    emit('done')
  } catch (err) {
    error.value = errorMessage(err)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog
    :open="Boolean(emargement)"
    :title="emargement ? `Corriger : ${fullName(emargement.utilisateur)}` : ''"
    @close="emit('close')"
  >
    <form v-if="emargement" class="form-grid" @submit.prevent="save">
      <p>Statut actuel : <StatusLabel :statut="emargement.statut" /></p>

      <fieldset class="choices">
        <legend class="field-label">Nouveau statut</legend>
        <label v-for="s in choices" :key="s" class="choice" :class="{ checked: nouveau === s }">
          <input v-model="nouveau" type="radio" name="statut" :value="s" />
          {{ STATUT_EMARGEMENT[s] }}
        </label>
      </fieldset>

      <label class="field">
        <span>Motif (obligatoire)</span>
        <textarea
          v-model="motif"
          class="input"
          rows="3"
          maxlength="500"
          placeholder="Exemple : feuille papier, réseau coupé en début de séance."
          required
        ></textarea>
      </label>

      <p class="field-hint">
        La correction est tracée : ancien et nouveau statut, motif, auteur et date. Rien n'est
        supprimé et le changement apparaîtra sur la feuille exportée.
      </p>
      <p v-if="error" class="notice notice-error">{{ error }}</p>

      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="emit('close')">Annuler</button>
        <button type="submit" class="btn btn-primary" :disabled="!valid || saving">
          Enregistrer la correction
        </button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  border: 0;
}

.choices legend {
  margin-bottom: 0.5rem;
}

.choice {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.55rem 0.9rem;
  border: 1.5px solid var(--c-border-strong);
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
}

.choice.checked {
  border-color: var(--c-ink);
  background: var(--c-accent-soft);
}

textarea {
  min-height: auto;
  resize: vertical;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}
</style>
