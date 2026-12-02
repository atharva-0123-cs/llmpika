import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_PET_ID, PETS, type PetId } from '@/lib/pets'

type PersistedPetState = {
  petId?: string
  visible?: boolean
}

type PetState = {
  petId: PetId
  visible: boolean
  setPet: (petId: PetId) => void
  setVisible: (visible: boolean) => void
}

export const usePetStore = create<PetState>()(
  persist(
    (set) => ({
      petId: DEFAULT_PET_ID,
      visible: true,
      setPet: (petId) => set({ petId, visible: true }),
      setVisible: (visible) => set({ visible }),
    }),
    {
      name: 'cola-pet',
      version: 2,
      migrate: (persisted) => {
        const state = (persisted ?? {}) as PersistedPetState
        const known = PETS.some((pet) => pet.id === state.petId)
        return {
          petId: known ? (state.petId as PetId) : DEFAULT_PET_ID,
          visible: state.visible ?? true,
        }
      },
    },
  ),
)
