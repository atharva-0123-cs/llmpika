import { Sprites } from '@pkmn/img'

export type PetId =
  | 'pikachu'
  | 'bulbasaur'
  | 'charmander'
  | 'squirtle'
  | 'eevee'
  | 'gengar'

export type PetType = 'Electric' | 'Grass' | 'Fire' | 'Water' | 'Normal' | 'Ghost'

export type PetSprite = {
  url: string
  width: number
  height: number
  pixelated: boolean
}

export type PetDefinition = {
  id: PetId
  name: string
  type: PetType
  accent: string
  cry: string
  power: string
  description: string
  sprite: PetSprite
}

function sprite(name: string): PetSprite {
  const info = Sprites.getPokemon(name, { gen: 'gen5ani', side: 'p2' })
  return {
    url: `/pokemon/${name}.gif`,
    width: info.w,
    height: info.h,
    pixelated: info.pixelated,
  }
}

export const PETS: readonly PetDefinition[] = [
  {
    id: 'pikachu',
    name: 'Pikachu',
    type: 'Electric',
    accent: '#f5c542',
    cry: 'Pika!',
    description: 'A bright little spark that zips around while answers stream.',
    power: 'Thunderbolt',
    sprite: sprite('pikachu'),
  },
  {
    id: 'bulbasaur',
    name: 'Bulbasaur',
    type: 'Grass',
    accent: '#68b86a',
    cry: 'Bulba!',
    description: 'A calm sprout that stays grounded while answers stream.',
    power: 'Vine Whip',
    sprite: sprite('bulbasaur'),
  },
  {
    id: 'charmander',
    name: 'Charmander',
    type: 'Fire',
    accent: '#f27a3d',
    cry: 'Char!',
    description: 'A warm-tailed buddy who gets excited about long replies.',
    power: 'Flamethrower',
    sprite: sprite('charmander'),
  },
  {
    id: 'squirtle',
    name: 'Squirtle',
    type: 'Water',
    accent: '#5aa6e8',
    cry: 'Squirt!',
    description: 'A steady shell that cools things down after an error.',
    power: 'Water Gun',
    sprite: sprite('squirtle'),
  },
  {
    id: 'eevee',
    name: 'Eevee',
    type: 'Normal',
    accent: '#c9a974',
    cry: 'Vee!',
    description: 'A curious companion who is always ready for a new idea.',
    power: 'Swift',
    sprite: sprite('eevee'),
  },
  {
    id: 'gengar',
    name: 'Gengar',
    type: 'Ghost',
    accent: '#9b7bd4',
    cry: 'Hehe!',
    description: 'A mischievous shadow who lurks near the composer.',
    power: 'Shadow Ball',
    sprite: sprite('gengar'),
  },
] as const

export const DEFAULT_PET_ID: PetId = 'pikachu'

export function getPet(id: PetId): PetDefinition {
  return PETS.find((pet) => pet.id === id) ?? PETS[0]
}
