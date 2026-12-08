import React, { useState } from 'react';
import { Pressable, type TextInputProps } from 'react-native';
import Icon from './Icon';
import { Input, V } from './ui';

// Lozinka s okom za prikaz: prepisano iz components/PasswordInput.tsx.
export default function PasswordInput({ cls = '', ...rest }: TextInputProps & { cls?: string }) {
  const [show, setShow] = useState(false);
  return (
    <V cls="relative justify-center">
      <Input secureTextEntry={!show} autoCapitalize="none" cls={`${cls} pr-12`} {...rest} />
      <Pressable onPress={() => setShow((v) => !v)} style={{ position: 'absolute', right: 12 }} hitSlop={10} accessibilityLabel={show ? 'Sakrij lozinku' : 'Prikaži lozinku'}>
        <Icon name="eye" size={20} color="#94a3b8" />
      </Pressable>
    </V>
  );
}
