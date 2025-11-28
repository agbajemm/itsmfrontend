import React, { useEffect, useRef } from 'react'
import { Chart as ChartJS, registerables } from 'chart.js'
import './ChartContainer.css'

ChartJS.register(...registerables)

const ChartContainer = ({ chartData, title, subtitle, size = 'normal' }) => {
  const chartRef = useRef(null)
  const chartInstance = useRef(null)

  useEffect(() => {
    if (!chartRef.current || !chartData) return

    const ctx = chartRef.current.getContext('2d')

    // Destroy previous chart instance
    if (chartInstance.current) {
      chartInstance.current.destroy()
    }

    // Create new chart
    chartInstance.current = new ChartJS(ctx, chartData)

    return () => {
      if (chartInstance.current) {
        chartInstance.current.destroy()
      }
    }
  }, [chartData])

  const getChartIcon = (title) => {
    if (title.toLowerCase().includes('agent') || title.toLowerCase().includes('performance')) {
      return 'fa-user-chart'
    }
    if (title.toLowerCase().includes('status') || title.toLowerCase().includes('distribution')) {
      return 'fa-chart-pie'
    }
    if (title.toLowerCase().includes('trend') || title.toLowerCase().includes('time')) {
      return 'fa-chart-line'
    }
    if (title.toLowerCase().includes('priority')) {
      return 'fa-exclamation-triangle'
    }
    if (title.toLowerCase().includes('response')) {
      return 'fa-clock'
    }
    if (title.toLowerCase().includes('hourly') || title.toLowerCase().includes('influx')) {
      return 'fa-calendar-clock'
    }
    if (title.toLowerCase().includes('subject') || title.toLowerCase().includes('area')) {
      return 'fa-tags'
    }
    return 'fa-chart-bar'
  }

  if (!chartData) return null

  return (
    <div className="chart-container">
      <div className="chart-header">
        <div>
          <div className="chart-title">
            <div className="chart-icon">
              <i className={`fas ${getChartIcon(title)}`}></i>
            </div>
            {title}
          </div>
          {subtitle && <div className="chart-subtitle">{subtitle}</div>}
        </div>
      </div>
      <div className={`chart-canvas-wrapper ${size}`}>
        <canvas ref={chartRef}></canvas>
      </div>
    </div>
  )
}

export default ChartContainer
