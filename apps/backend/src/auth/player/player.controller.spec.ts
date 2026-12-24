import { BadRequestException } from '@nestjs/common';
import { PlayerController } from './player.controller';

jest.mock('uuid', () => ({ v4: () => 'uuid-de-test' }));

const create = jest.fn().mockResolvedValue({});
const controller = new PlayerController({ create } as never);
const join = async (body?: object) => controller.join('ABCDE', body);

beforeEach(() => create.mockClear());

describe('PlayerController', () => {
  it.each([
    ['sans corps', undefined],
    ['sans pseudo', { avatar: '🦊' }],
    ['pseudo qui n’est pas un texte', { pseudo: 12, avatar: '🦊' }],
    ['pseudo trop court une fois nettoyé', { pseudo: ' a ', avatar: '🦊' }],
    ['pseudo de 21 caractères', { pseudo: 'a'.repeat(21), avatar: '🦊' }],
    ['pseudo de 11 emoji', { pseudo: '🦊'.repeat(11), avatar: '🦊' }],
    ['sans avatar', { pseudo: 'Ana' }],
    ['avatar vide', { pseudo: 'Ana', avatar: '' }],
    ['avatar qui n’est pas un texte', { pseudo: 'Ana', avatar: ['a'] }],
    ['avatar trop long', { pseudo: 'Ana', avatar: 'a'.repeat(17) }],
  ])('répond 400 : %s', async (_cas, body) => {
    await expect(join(body)).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    [' Ana ', 'Ana', '🕵️'],
    ['🦊'.repeat(10), '🦊'.repeat(10), '#e74c3c'],
  ])('accepte « %s »', async (saisi, pseudo, avatar) => {
    await join({ pseudo: saisi, avatar });
    expect(create).toHaveBeenCalledWith('ABCDE', pseudo, avatar);
  });
});
