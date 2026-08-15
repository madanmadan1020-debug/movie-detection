function Result({ result }) {
  if (!result) {
    return null
  }

  return (
    <p className="result">
      {result}
    </p>
  )
}

export default Result