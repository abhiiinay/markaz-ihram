import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { FamilyTreeEditor, FamilyTreeView } from './FamilyTree'
import { emptyFamilyTree, type FamilyTreeForm } from './schema'

/** Holds the tree like the form does, and shows its order for the checks. */
function Harness({ onTree }: { onTree?: (tree: FamilyTreeForm) => void }) {
  const [tree, setTree] = useState(emptyFamilyTree())
  return (
    <FamilyTreeEditor
      value={tree}
      clientName="Muhammed Shafi"
      onChange={(next) => {
        setTree(next)
        onTree?.(next)
      }}
    />
  )
}

test('starts with father, mother and the client, named from the form', () => {
  render(<Harness />)

  expect(screen.getByLabelText('Father name')).toBeInTheDocument()
  expect(screen.getByLabelText('Mother name')).toBeInTheDocument()
  expect(screen.getByText('Muhammed Shafi')).toBeInTheDocument()
  expect(screen.queryByLabelText('Sibling 1 name')).not.toBeInTheDocument()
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

test('a sibling can be removed, but the client cannot', async () => {
  const user = userEvent.setup()
  render(<Harness />)

  await user.click(screen.getByRole('button', { name: 'Add a younger sibling' }))
  expect(screen.getByLabelText('Sibling 1 name')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Remove Sibling 1' }))
  expect(screen.queryByLabelText('Sibling 1 name')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Remove Client/ })).not.toBeInTheDocument()
})

test('the client file draws the saved tree', () => {
  render(
    <FamilyTreeView
      clientName="Muhammed Shafi"
      tree={{
        father: { name: 'Abdul Kareem', age: 52 },
        mother: { name: 'Sainaba', age: null },
        children: [
          { name: 'Fida', age: 17, is_client: false },
          { name: null, age: null, is_client: true },
        ],
        notes: 'Grandmother lives with them.',
      }}
    />,
  )

  expect(screen.getByText('Abdul Kareem')).toBeInTheDocument()
  expect(screen.getByText('52 years')).toBeInTheDocument()
  expect(within(screen.getByText('Sibling 1').parentElement!.parentElement!).getByText('Fida')).toBeInTheDocument()
  expect(screen.getByText('Muhammed Shafi')).toBeInTheDocument()
  expect(screen.getByText('Grandmother lives with them.')).toBeInTheDocument()
})
