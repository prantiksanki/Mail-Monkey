import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../shared/widgets/brand_logo.dart';
import '../../shared/widgets/state_views.dart';
import 'auth_controller.dart';
import 'data/auth_repository.dart';
import '../../shared/widgets/glass.dart';
import '../../shared/widgets/glass_button.dart';
import '../../shared/widgets/waves_background.dart';
import 'google_logo.dart';

class SignInScreen extends ConsumerStatefulWidget {
  const SignInScreen({super.key});

  @override
  ConsumerState<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends ConsumerState<SignInScreen> {
  SignInProvider? _busy;

  Future<void> _signIn(SignInProvider provider) async {
    setState(() => _busy = provider);
    try {
      await ref.read(authControllerProvider.notifier).signIn(provider);
    } on AuthException catch (e) {
      if (mounted && e.code != 'cancelled') {
        showMessage(context, e.userMessage, error: true);
      }
    } catch (e) {
      if (mounted) showMessage(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: Stack(
        children: [
          const Positioned.fill(child: WavesBackground(veil: 0.22)),
          SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 420),
                  child: GlassSurface(
                    radius: 36,
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(22, 36, 22, 28),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const BrandLogo(height: 96),
                          const SizedBox(height: 32),
                          Text(
                            'Welcome back.',
                            textAlign: TextAlign.center,
                            style: theme.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w700),
                          ),
                          const SizedBox(height: 28),
                          GlassButton(
                            onPressed: _busy == null ? () => _signIn(SignInProvider.google) : null,
                            icon: _busy == SignInProvider.google ? const _Spinner() : const GoogleLogo(),
                            label: 'Continue with Google',
                          ),
                          const SizedBox(height: 16),
                          GlassButton(
                            onPressed: _busy == null ? () => _signIn(SignInProvider.microsoft) : null,
                            icon: _busy == SignInProvider.microsoft ? const _Spinner() : const _MicrosoftLogo(),
                            label: 'Continue with Microsoft',
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Microsoft's four squares.
class _MicrosoftLogo extends StatelessWidget {
  const _MicrosoftLogo();

  @override
  Widget build(BuildContext context) => const SizedBox.square(
    dimension: 20,
    child: Wrap(
      spacing: 2,
      runSpacing: 2,
      children: [
        ColoredBox(color: Color(0xFFF25022), child: SizedBox.square(dimension: 9)),
        ColoredBox(color: Color(0xFF7FBA00), child: SizedBox.square(dimension: 9)),
        ColoredBox(color: Color(0xFF00A4EF), child: SizedBox.square(dimension: 9)),
        ColoredBox(color: Color(0xFFFFB900), child: SizedBox.square(dimension: 9)),
      ],
    ),
  );
}

class _Spinner extends StatelessWidget {
  const _Spinner();

  @override
  Widget build(BuildContext context) =>
      const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2));
}
