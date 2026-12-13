<script lang="ts" setup>
import LoginLayout from './components/LoginLayout.vue'
import {
  LoginForm,
  MobileForm,
  QrCodeForm,
  RegisterForm,
  SSOLoginVue,
  ForgetPasswordForm
} from './components'

defineOptions({ name: 'Login' })
</script>

<template>
  <LoginLayout>
    <LoginForm />
    <MobileForm />
    <QrCodeForm />
    <RegisterForm />
    <SSOLoginVue />
    <ForgetPasswordForm />
  </LoginLayout>
</template>
