import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { FamilyTreeEditor, FamilyTreeView } from './FamilyTree'
import type { MaritalStatus } from './options'
import { emptyFamilyTree, type FamilyTreeForm } from './schema'

/** Holds the tree like the form does. */
function Harness({ maritalStatus = '', onTree }: { maritalStatus?: MaritalStatus | ''; onTree?: (tree: FamilyTreeForm) => void }) {
  const [tree, setTree] = useState(emptyFamilyTree())
  return (
    <FamilyTreeEditor
      value={tree}
      clientName="Muhammed Shafi"
      clientGender="male"
      maritalStatus={maritalStatus}
      onChange={(next) => {
        setTree(next)
        onTree?.(next)
      }}
    />
  )
}

/** The box (square, circle or diamond) that holds a given input. */
const boxOf = (label: string) => screen.getByLabelText(label).closest('[data-shape]')!

test('starts with father as a square, mother as a circle, and the client', () => {
  render(<Harness />)

  expect(boxOf('Father name')).toHaveAttribute('data-shape', 'male')
  expect(boxOf('Mother name')).toHaveAttribute('data-shape', 'female')
  expect(screen.getByText('Muhammed Shafi')).toBeInTheDocument()
  expect(screen.queryByLabelText('Spouse name')).not.toBeInTheDocument()
})

test('+ adds younger siblings on the right and older ones on the left', async () => {
  let latest: FamilyTreeForm = emptyFamilyTree()
  const user = userEvent.setup()
  render(<Harness onTree={(tree) => (latest = tree)} />)

  await user.click(screen.getByRole('button', { name: 'Add a younger sibling' }))
  await user.type(screen.getByLabelText('Sibling 1 name'), 'Hiba')
  await user.click(screen.getByRole('button', { name: 'Add an older sibling' }))
  await user.type(screen.getByLabelText('Sibling 1 name'), 'Fida')

  expect(latest.children.map((c) => (c.is_client ? 'client' : c.name))).toEqual(['Fida', 'client', 'Hiba'])
})

test('a sibling\'s gender sets the shape, and a sibling can be removed', async () => {
  const user = userEvent.setup()
  render(<Harness />)

  await user.click(screen.getByRole('button', { name: 'Add a younger sibling' }))
  expect(boxOf('Sibling 1 name')).toHaveAttribute('data-shape', 'unknown')
  await user.click(within(screen.getByRole('radiogroup', { name: 'Sibling 1 gender' })).getByRole('radio', { name: 'Female' }))
  expect(boxOf('Sibling 1 name')).toHaveAttribute('data-shape', 'female')

  await user.click(screen.getByRole('button', { name: 'Remove Sibling 1' }))
  expect(screen.queryByLabelText('Sibling 1 name')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Remove Client/ })).not.toBeInTheDocument()
})

test('ticking "died" marks the person', async () => {
  const user = userEvent.setup()
  render(<Harness />)

  await user.click(screen.getByLabelText('Father has died'))

  expect(boxOf('Father name')).toHaveTextContent('died')
})

test('a married client gets a spouse box and + for their own children', async () => {
  let latest: FamilyTreeForm = emptyFamilyTree()
  const user = userEvent.setup()
  render(<Harness maritalStatus="married" onTree={(tree) => (latest = tree)} />)

  await user.type(screen.getByLabelText('Spouse name'), 'Shahana')
  await user.click(screen.getByRole('button', { name: 'Add a child of the client' }))
  await user.type(screen.getByLabelText('Child 1 name'), 'Ameen')
  await user.click(within(screen.getByRole('radiogroup', { name: 'Child 1 gender' })).getByRole('radio', { name: 'Male' }))

  expect(latest.spouse.name).toBe('Shahana')
  expect(latest.own_children.map((c) => [c.name, c.gender])).toEqual([['Ameen', 'male']])
  expect(boxOf('Child 1 name')).toHaveAttribute('data-shape', 'male')
})

test('a widowed client\'s spouse is marked as died and cannot be unticked', () => {
  render(<Harness maritalStatus="widowed" />)

  const died = screen.getByLabelText('Spouse has died')
  expect(died).toBeChecked()
  expect(died).toBeDisabled()
})

test('the client file draws the saved tree with spouse and children', () => {
  render(
    <FamilyTreeView
      clientName="Muhammed Shafi"
      clientGender="male"
      maritalStatus="married"
      tree={{
        father: { name: 'Abdul Kareem', age: 72, deceased: true },
        mother: { name: 'Sainaba', age: null, deceased: false },
        children: [
          { name: 'Fida', age: 40, gender: 'female', deceased: false, is_client: false },
          { name: null, age: null, gender: null, deceased: false, is_client: true },
        ],
        spouse: { name: 'Shahana', age: 31, gender: 'female', deceased: false },
        own_children: [{ name: 'Ameen', age: 6, gender: 'male', deceased: false }],
        notes: 'Grandmother lives with them.',
      }}
    />,
  )

  expect(screen.getByText('Abdul Kareem').closest('[data-shape]')).toHaveTextContent('died')
  expect(screen.getByText('Fida').closest('[data-shape]')).toHaveAttribute('data-shape', 'female')
  expect(screen.getByText('Shahana')).toBeInTheDocument()
  expect(screen.getByText('Ameen').closest('[data-shape]')).toHaveAttribute('data-shape', 'male')
  expect(screen.getByText('Grandmother lives with them.')).toBeInTheDocument()
})
