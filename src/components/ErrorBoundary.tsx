import React, { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
    };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('KKU Startup ErrorBoundary caught:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendlyMessage = 'ระบบพบข้อผิดพลาดในการเชื่อมต่อข้อมูล กรุณาลองใหม่อีกครั้ง';
      if (this.state.errorMessage.includes('Quota exceeded')) {
        friendlyMessage =
          'โควต้าการใช้งานฐานข้อมูลประจำวันเต็มแล้ว กรุณาลองใหม่ในวันถัดไปหรืออัปเกรดแผนการใช้งานใน Firebase Console';
      } else if (
        this.state.errorMessage.includes('permission') ||
        this.state.errorMessage.includes('PERMISSION_DENIED')
      ) {
        friendlyMessage =
          'บัญชีของคุณไม่มีสิทธิ์ดำเนินการในส่วนนี้ กรุณาตรวจสอบการเข้าสู่ระบบหรือสิทธิ์ผู้ดูแลชุมนุม';
      }

      return (
        <div className="min-h-screen bg-white flex items-center justify-center px-6 py-16">
          <div className="max-w-md w-full border border-[#EBE4E4] rounded-xl p-8 bg-[#FAF7F7]">
            <p className="text-xs font-medium text-[#B91C26] mb-2">
              KKU Startup · แจ้งเตือนระบบ
            </p>
            <h1 className="text-xl font-bold text-[#1A1617] mb-3">
              ไม่สามารถโหลดข้อมูลได้ชั่วคราว
            </h1>
            <p className="text-sm text-[#625A5C] leading-relaxed mb-6">
              {friendlyMessage}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#B91C26] hover:bg-[#99151E] rounded-lg transition-colors cursor-pointer"
            >
              รีเฟรชหน้าเว็บ
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
